// 千问只选愿望。执行进度按实际发生的事件记录，窗口到期不清零。
export const dreams = {
  hungry: '填饱肚子',
  balance: '吃得均衡',
  vitality: '养足精神',
  delight: '逗你开心',
  discover: '探索花园',
  solitude: '想静一静',
}
export const performances = {
  wavePaw: '挥爪招手',
  peek: '捂脸偷看',
  bow: '鞠个躬',
  wink: '眨一只眼',
  twirl: '转个圈',
  nod: '连点三下头',
  ears: '抖抖耳朵',
  clap: '拍拍小爪',
  stand: '踮脚望你',
  cuddle: '抱爪歪头',
}
export const steps = {
  seekSeed: '找到瓜子吃掉',
  smellSeed: '闻闻再吃瓜子',
  sip: '去喝水',
  nibble: '吃点蔬菜',
  jog: '去跑轮',
  nap: '进窝小睡',
  stroll: '探路散步',
  inspect: '闻闻附近',
  butterfly: '观察蝴蝶',
  burrow: '刨土探宝',
  hideFood: '埋好存粮',
  groom: '洗洗脸',
  loosen: '舒展身体',
  wait: '等伙伴回来',
  ...performances,
}
export const activities = {
  seekSeed: 'forage',
  smellSeed: 'forage',
  sip: 'forage',
  nibble: 'forage',
  jog: 'wheel',
  nap: 'sleep',
  stroll: 'roam',
  inspect: 'sniff',
  butterfly: 'watch',
  burrow: 'dig',
  hideFood: 'cache',
  groom: 'wash',
  loosen: 'stretch',
}
export const quotas = { hungry: 3, balance: 3, vitality: 2, delight: 10, discover: 3, solitude: 1 }
export const achievements = [
  'seed',
  'water',
  'veg',
  'run',
  'rest',
  'dig',
  'sniff',
  'watch',
  'roam',
  'cache',
  'quiet',
  ...Object.keys(performances),
]
export function validLife(l) {
  return (
    !!l &&
    (l.wish === '' || (typeof l.wish === 'string' && Object.hasOwn(dreams, l.wish))) &&
    Array.isArray(l.done) &&
    l.done.length <= 10 &&
    l.done.every((k) => achievements.includes(k)) &&
    Array.isArray(l.foods) &&
    l.foods.length <= 4 &&
    l.foods.every((k) => ['feed', 'water', 'carrot', 'cabbage'].includes(k)) &&
    [0, 1, 2].includes(l.upset) &&
    typeof l.choosing === 'boolean' &&
    typeof l.audience === 'boolean' &&
    typeof l.complete === 'boolean'
  )
}
export function wishesFor(c) {
  const l = c.life,
    [energy, , full] = c.needs
  if (l.upset) return ['solitude']
  if (energy < 25) return ['vitality']
  if (
    !l.complete &&
    l.wish &&
    l.wish !== 'solitude' &&
    !(l.wish === 'hungry' && full >= 85) &&
    !(l.wish === 'delight' && !l.audience) &&
    !(full < 6 && l.wish !== 'hungry' && l.foods.includes('feed'))
  )
    return l.wish === 'discover' && l.audience ? [l.wish, 'delight'] : [l.wish]
  const options = ['discover', 'vitality']
  if (l.audience) options.push('delight')
  if (full >= 45) options.push('balance')
  if (full < 50 && l.foods.includes('feed')) options.unshift('hungry')
  return options.filter((k) => !l.complete || k !== l.wish)
}
export function nextSteps(c) {
  const { wish, done, foods, audience, complete, upset } = c.life
  const palm = c.mode === 'hold'
  if (upset || (wish === 'solitude' && !complete)) return ['wait', 'loosen']
  if (wish === 'delight' && !complete) {
    if (!audience) return ['wait', 'groom']
    const moves = Object.keys(performances).filter((k) => !done.includes(k))
    return moves.length === 1 ? [...moves, moves[0] + 'Soft'] : moves
  }
  if (palm) return ['groom', 'loosen', 'inspect'].filter((k) => k !== c.reaction)
  if (complete) return ['groom', 'loosen', 'inspect', 'stroll'].filter((k) => k !== c.reaction)
  if (wish === 'hungry') {
    if (foods.includes('feed') && c.needs[2] < 85) return ['seekSeed', 'smellSeed']
    return ['inspect', 'stroll']
  }
  let list = []
  if (wish === 'balance') {
    if (!done.includes('water') && foods.includes('water')) list.push('sip')
    if (!done.includes('veg') && (foods.includes('carrot') || foods.includes('cabbage')))
      list.push('nibble')
    if (!done.includes('run') && c.needs[0] > 32) list.push('jog')
    if (c.needs[0] <= 32) list.push('nap')
  } else if (wish === 'vitality') {
    if (!done.includes('run') && c.needs[0] > 32) list.push('jog')
    if (!done.includes('rest') || c.needs[0] <= 32) list.push('nap')
  } else {
    if (!done.includes('dig') && c.soil) list.push('burrow')
    if (!done.includes('cache') && c.canCache) list.push('hideFood')
    if (!done.includes('roam')) list.push('stroll')
    if (!done.includes('sniff')) list.push('inspect')
    if (!done.includes('watch') && !c.soil && !c.canCache) list.push('butterfly')
  }
  if (!list.length) return ['inspect', 'stroll']
  // 最后一项任务仍有两种节奏可选，避免连续做无关动作来拖延。
  if (list.length === 1) list.push(list[0] + 'Soft')
  return list
}
export function stepName(id) {
  const base = id.replace(/Soft$/, '')
  return (base === id ? '' : '慢慢') + steps[base]
}
