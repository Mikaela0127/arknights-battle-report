// Alliance tier rules for 卫戍协议·规程 (act3autochess, versions V3_1 and V3_1_1), taken
// from the game's activity table (autoChessData / effectDescParamDataDict, as mirrored in
// Kengxxiao/ArknightsGameData). Skland's metadata does not carry them. `people`: distinct
// operators of the alliance on the field; `golden`: elite (merged) ones only; `stack`:
// the alliance's layer count. Each threshold reached is one tier; `none`: no tiers.
// A new season may change these; unknown alliances fall back to "activated = tier 1".
export const TIER_SOURCE = 'act3autochess V3_1'

export const ALLIANCE_TIERS = {
    yanShip: ['people', 3, 6],
    sargonShip: ['people', 3, 6],
    victoriaShip: ['people', 3, 6],
    kjeragShip: ['people', 3, 6],
    egirShip: ['people', 3, 6],
    siracusaShip: ['people', 3, 6],
    kazimierzShip: ['people', 3, 6],
    ursusShip: ['people', 3, 6],
    iberiaShip: ['people', 3, 6],
    lethaniaShip: ['people', 3, 6],
    preciShip: ['people', 2, 3],
    steadShip: ['people', 2, 3],
    deputShip: ['people', 2, 3],
    indomShip: ['people', 2, 3],
    docShip: ['people', 2, 3],
    arcaneShip: ['people', 2, 3],
    suntShip: ['golden', 2, 5],
    swiftShip: ['stack', 0, 40],
    skillfulShip: ['stack', 0, 40],
    raidShip: ['stack', 0, 50],
    miraShip: ['stack', 0, 100],
    investShip: ['stack', 0, 100],
    visiShip: ['stack', 80, 150],
    maniShip: ['none'],
    emptyShip: ['none'],
    soloShip: ['none']
}
