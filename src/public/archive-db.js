// IndexedDB storage for the local archive. Rules live in archive-core.js.
import { mergeMatch, newerResource } from './archive-core.js'

const DB_NAME = 'arknights-battle-report'
const DB_VERSION = 1

function request(req) {
    return new Promise((resolve, reject) => {
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
    })
}

function done(tx) {
    return new Promise((resolve, reject) => {
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
        tx.onabort = () => reject(tx.error ?? new Error('transaction aborted'))
    })
}

export async function openArchive(factory = globalThis.indexedDB) {
    if (!factory) throw new Error('IndexedDB unavailable')
    const open = factory.open(DB_NAME, DB_VERSION)
    open.onupgradeneeded = () => {
        const db = open.result
        if (!db.objectStoreNames.contains('matches')) {
            db.createObjectStore('matches', { keyPath: ['uid', 'id'] }).createIndex('uid', 'uid')
        }
        if (!db.objectStoreNames.contains('resources')) db.createObjectStore('resources', { keyPath: ['seasonId', 'versionId'] })
        if (!db.objectStoreNames.contains('roles')) db.createObjectStore('roles', { keyPath: 'uid' })
    }
    const db = await request(open)
    return new Archive(db)
}

class Archive {
    constructor(db) {
        this.db = db
    }

    /**
     * Upsert matches in one transaction (all or nothing); returns how many were new.
     * Duplicates within the batch are merged first. No await inside the transaction:
     * each get queues its put from its own success callback.
     */
    async putMatches(matches) {
        const byKey = new Map()
        for (const match of matches) {
            const key = JSON.stringify([match.uid, match.id])
            byKey.set(key, mergeMatch(byKey.get(key), match))
        }
        if (!byKey.size) return 0
        const tx = this.db.transaction('matches', 'readwrite')
        const finished = done(tx)
        const store = tx.objectStore('matches')
        let added = 0
        for (const match of byKey.values()) {
            const get = store.get([match.uid, match.id])
            get.onsuccess = () => {
                if (!get.result) added++
                store.put(mergeMatch(get.result, match))
            }
        }
        await finished
        return added
    }

    /** Store season metadata, keeping whichever copy was fetched later. */
    async putResources(resources) {
        const byKey = new Map()
        for (const resource of resources) {
            const key = JSON.stringify([resource.seasonId, resource.versionId])
            byKey.set(key, newerResource(byKey.get(key), resource))
        }
        if (!byKey.size) return
        const tx = this.db.transaction('resources', 'readwrite')
        const finished = done(tx)
        const store = tx.objectStore('resources')
        for (const resource of byKey.values()) {
            const get = store.get([resource.seasonId, resource.versionId])
            get.onsuccess = () => store.put(newerResource(get.result, resource))
        }
        await finished
    }

    async putRoles(roles) {
        if (!roles.length) return
        const tx = this.db.transaction('roles', 'readwrite')
        const finished = done(tx)
        for (const role of roles) tx.objectStore('roles').put({ uid: role.uid, name: role.name, channel: role.channel })
        await finished
    }

    getRoles() {
        return request(this.db.transaction('roles').objectStore('roles').getAll())
    }

    getResources() {
        return request(this.db.transaction('resources').objectStore('resources').getAll())
    }

    async resourceKeys() {
        const tx = this.db.transaction('resources')
        const keys = await request(tx.objectStore('resources').getAllKeys())
        return new Set(keys.map(key => JSON.stringify(key)))
    }

    countMatches(uid) {
        const store = this.db.transaction('matches').objectStore('matches')
        return request(uid ? store.index('uid').count(uid) : store.count())
    }

    /** Newest first; limit 0 means all. */
    async recentMatches(uid, limit) {
        const store = this.db.transaction('matches').objectStore('matches')
        const all = await request(uid ? store.index('uid').getAll(uid) : store.getAll())
        all.sort((a, b) => (b.endTs ?? 0) - (a.endTs ?? 0))
        return limit ? all.slice(0, limit) : all
    }

    async dump() {
        const tx = this.db.transaction(['roles', 'matches', 'resources'])
        const [roles, matches, resources] = await Promise.all(['roles', 'matches', 'resources']
            .map(name => request(tx.objectStore(name).getAll())))
        return { roles, matches, resources }
    }

    async clear() {
        const tx = this.db.transaction(['roles', 'matches', 'resources'], 'readwrite')
        const finished = done(tx)
        for (const name of ['roles', 'matches', 'resources']) tx.objectStore(name).clear()
        await finished
    }
}
