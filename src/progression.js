export const DEFAULT_STATS = {
  sessions: 0,
  distanceMeters: 0,
  driftPoints: 0,
  completedMissions: 0,
  collisions: 0,
  bestSpeed: 0,
  creditsEarned: 0,
  coinTokensCollected: 0,
};

export const DAILY_CHALLENGES = [
  { id: 'distance', title: 'Open-road miles', description: 'Drive 3 km today', target: 3000, rewardCoins: 150, rewardXp: 100 },
  { id: 'drift', title: 'Clean slide', description: 'Score 1,000 drift points', target: 1000, rewardCoins: 200, rewardXp: 125 },
  { id: 'events', title: 'Event finisher', description: 'Complete an event', target: 1, rewardCoins: 250, rewardXp: 150 },
  { id: 'tokens', title: 'Street sweep', description: 'Collect 5 street tokens today', target: 5, rewardCoins: 125, rewardXp: 100 },
];

export const ACHIEVEMENTS = [
  { id: 'first-event', title: 'First Finish', description: 'Complete your first event', check: (stats) => stats.completedMissions >= 1 },
  { id: 'distance-10k', title: 'Long Haul', description: 'Drive 10 km in total', check: (stats) => stats.distanceMeters >= 10000 },
  { id: 'drift-ace', title: 'Drift Ace', description: 'Earn 5,000 drift points', check: (stats) => stats.driftPoints >= 5000 },
  { id: 'speed-200', title: 'Two Hundred Club', description: 'Reach 200 km/h', check: (stats) => stats.bestSpeed >= 200 },
  { id: 'collector', title: 'Car Collector', description: 'Unlock five vehicles', check: (_, save) => save.unlocked.length >= 5 },
  { id: 'token-hunter', title: 'Token Hunter', description: 'Collect 25 street tokens', check: (stats) => stats.coinTokensCollected >= 25 },
];

export function getLocalDateKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function createDaily(date) {
  return { date, progress: { distance: 0, drift: 0, events: 0, tokens: 0 }, claimed: [] };
}

export function normalizeProgress(save, date = new Date()) {
  const dateKey = getLocalDateKey(date);
  const daily = save.daily?.date === dateKey
    ? {
      date: dateKey,
      progress: { distance: 0, drift: 0, events: 0, tokens: 0, ...save.daily.progress },
      claimed: Array.isArray(save.daily.claimed) ? save.daily.claimed : [],
    }
    : createDaily(dateKey);
  return {
    ...save,
    stats: { ...DEFAULT_STATS, ...save.stats },
    achievements: Array.isArray(save.achievements) ? save.achievements : [],
    daily,
  };
}

export function applyProgress(save, update = {}, date = new Date()) {
  const normalized = normalizeProgress(save, date);
  const stats = {
    ...normalized.stats,
    sessions: normalized.stats.sessions + Math.max(0, update.sessions || 0),
    distanceMeters: normalized.stats.distanceMeters + Math.max(0, update.distance || 0),
    driftPoints: normalized.stats.driftPoints + Math.max(0, update.drift || 0),
    completedMissions: normalized.stats.completedMissions + Math.max(0, update.missions || 0),
    collisions: normalized.stats.collisions + Math.max(0, update.collisions || 0),
    bestSpeed: Math.max(normalized.stats.bestSpeed, update.bestSpeed || 0),
    coinTokensCollected: normalized.stats.coinTokensCollected + Math.max(0, update.tokens || 0),
  };
  const daily = {
    ...normalized.daily,
    progress: {
      distance: Math.min(DAILY_CHALLENGES[0].target, normalized.daily.progress.distance + Math.max(0, update.distance || 0)),
      drift: Math.min(DAILY_CHALLENGES[1].target, normalized.daily.progress.drift + Math.max(0, update.drift || 0)),
      events: Math.min(DAILY_CHALLENGES[2].target, normalized.daily.progress.events + Math.max(0, update.missions || 0)),
      tokens: Math.min(DAILY_CHALLENGES[3].target, normalized.daily.progress.tokens + Math.max(0, update.tokens || 0)),
    },
  };
  const newlyClaimed = DAILY_CHALLENGES.filter((challenge) => (
    daily.progress[challenge.id] >= challenge.target && !daily.claimed.includes(challenge.id)
  ));
  daily.claimed = [...daily.claimed, ...newlyClaimed.map((challenge) => challenge.id)];
  const rewardCoins = newlyClaimed.reduce((total, challenge) => total + challenge.rewardCoins, update.rewardCoins || 0);
  const rewardXp = newlyClaimed.reduce((total, challenge) => total + challenge.rewardXp, update.rewardXp || 0);
  const unlocked = [...normalized.achievements];
  ACHIEVEMENTS.forEach((achievement) => {
    if (!unlocked.includes(achievement.id) && achievement.check(stats, normalized)) unlocked.push(achievement.id);
  });
  const xp = normalized.xp + rewardXp;
  return {
    ...normalized,
    stats: { ...stats, creditsEarned: stats.creditsEarned + rewardCoins },
    daily,
    achievements: unlocked,
    coins: normalized.coins + rewardCoins,
    xp,
    level: Math.floor(xp / 1000) + 1,
  };
}
