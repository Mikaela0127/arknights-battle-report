// IndexedDB storage for Integrated Strategies runs. A database of its own, so the
// Stronghold Protocol archive (archive-db.js) is never upgraded or touched. Rules live
// in core.js.
import { mergeRun, newerTopicInfo, runKey } from './core.js'

const DB_NAME = 'arknights-rogue'
// 2 adds `roles`; an upgrade from 1 only creates the missing store, so stored runs stay.
const DB_VERSION = 2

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

export async function openRogueStore(factory = globalThis.indexedDB) {
    if (!factory) throw new Error('IndexedDB unavailable')
    const open = factory.open(DB_NAME, DB_VERSION)
    open.onupgradeneeded = () => {
        const db = open.result
        if (!db.objectStoreNames.contains('runs')) {
            db.createObjectStore('runs', { keyPath: ['uid', 'topicId', 'id'] }).createIndex('uid', 'uid')
        }
        if (!db.objectStoreNames.contains('topics')) {
            db.createObjectStore('topics', { keyPath: ['uid', 'topicId'] }).createIndex('uid', 'uid')
        }
        if (!db.objectStoreNames.contains('roles')) db.createObjectStore('roles', { keyPath: 'uid' })
    }
    return new RogueStore(await request(open))
}

class RogueStore {
    constructor(db) {
        this.db = db
        // A newer page in another tab wants to upgrade: step aside rather than block it.
        db.onversionchange = () => db.close()
    }

    /**
     * Upsert runs in one transaction (all or nothing); returns how many were new.
     * Duplicates within the batch are merged first. No await inside the transaction:
     * each get queues its put from its own success callback.
     */
    async putRuns(runs) {
        const byKey = new Map()
        for (const run of runs) byKey.set(runKey(run), mergeRun(byKey.get(runKey(run)), run))
        if (!byKey.size) return 0
        const tx = this.db.transaction('runs', 'readwrite')
        const finished = done(tx)
        const store = tx.objectStore('runs')
        let added = 0
        for (const run of byKey.values()) {
            const get = store.get([run.uid, run.topicId, run.id])
            get.onsuccess = () => {
                if (!get.result) added++
                store.put(mergeRun(get.result, run))
            }
        }
        await finished
        return added
    }

    /** Store each theme's latest answer (career, history summary, item names). */
    async putTopics(infos) {
        const byKey = new Map()
        for (const info of infos) {
            const key = JSON.stringify([info.uid, info.topicId])
            byKey.set(key, newerTopicInfo(byKey.get(key), info))
        }
        if (!byKey.size) return
        const tx = this.db.transaction('topics', 'readwrite')
        const finished = done(tx)
        const store = tx.objectStore('topics')
        for (const info of byKey.values()) {
            const get = store.get([info.uid, info.topicId])
            get.onsuccess = () => store.put(newerTopicInfo(get.result, info))
        }
        await finished
    }

    /** Roles of the bound account, so stored runs keep a name after the Cred is gone. */
    async putRoles(roles) {
        if (!roles.length) return
        const tx = this.db.transaction('roles', 'readwrite')
        const finished = done(tx)
        for (const role of roles) tx.objectStore('roles').put({ uid: role.uid, name: role.name, channel: role.channel })
        await finished
    }

    roles() {
        return request(this.db.transaction('roles').objectStore('roles').getAll())
    }

    runs(uid) {
        const store = this.db.transaction('runs').objectStore('runs')
        return request(uid ? store.index('uid').getAll(uid) : store.getAll())
    }

    topics(uid) {
        const store = this.db.transaction('topics').objectStore('topics')
        return request(uid ? store.index('uid').getAll(uid) : store.getAll())
    }

    /** Roles with anything stored, runs or theme answers. */
    async uids() {
        const tx = this.db.transaction(['runs', 'topics'])
        const [runs, topics] = await Promise.all(['runs', 'topics'].map(name => request(tx.objectStore(name).index('uid').getAllKeys())))
        return [...new Set([...runs, ...topics].map(key => key[0]))]
    }

    countRuns(uid) {
        const store = this.db.transaction('runs').objectStore('runs')
        return request(uid ? store.index('uid').count(uid) : store.count())
    }

    async clear() {
        const tx = this.db.transaction(['runs', 'topics', 'roles'], 'readwrite')
        const finished = done(tx)
        for (const name of ['runs', 'topics', 'roles']) tx.objectStore(name).clear()
        await finished
    }
}
