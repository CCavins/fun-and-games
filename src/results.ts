import { bests } from './games.ts'
import { icon } from './icons.ts'
import { nextMedal } from './medals.ts'
import { record, type Reward } from './profile.ts'
import { isDaily } from './slot.ts'

/** Add a run to the player's profile and say what it earned. */
export function settle(id: string, score: number, previousBest: number, finished: boolean): Reward[] {
  return record(id, score, { finished, daily: isDaily(), previousBest, bests: bests() })
}

export function rewardList(rewards: Reward[]): string {
  return rewards.map(reward => `<li class="${reward.kind}">${reward.kind === 'medal'
    ? `<i class="medal won ${['bronze', 'silver', 'gold'][(reward.tier ?? 1) - 1]}"></i>`
    : icon(reward.kind === 'goal' ? 'check' : 'trophy')}<span>${reward.kind === 'goal' ? 'Goal done: ' : reward.kind === 'achievement' ? 'Achievement: ' : ''}${reward.text}</span></li>`).join('')
}

/** What to aim for next, based on the best score so far. */
export function nextGoal(id: string, score: number, best: number): string {
  if (isDaily()) return score >= best ? 'That’s today’s best. Can you top it?' : `${(best - score + 1).toLocaleString()} more to beat today’s best`
  const medal = nextMedal(id, Math.max(score, best))
  if (score < best && best - score <= best * 0.25) return `Just ${(best - score + 1).toLocaleString()} short of your best`
  return medal ? `Next: ${medal.name} medal at ${medal.target.toLocaleString()}` : ''
}
