import { describe, expect, it } from 'vitest'
import { AUTO_COMMENT, generateAutoComment } from '../src/utils/autoComment'

describe('自动点评规则（PRD 11.2 / 11.3）', () => {
  it('全部完成（100%）', () => {
    expect(generateAutoComment(4, 4, 'normal')).toBe(AUTO_COMMENT.allDone)
  })

  it('完成率 80% 归入 80% 以上', () => {
    expect(generateAutoComment(4, 5, 'normal')).toBe(AUTO_COMMENT.great)
  })

  it('完成率 60% 归入 50%～80%', () => {
    expect(generateAutoComment(3, 5, 'normal')).toBe(AUTO_COMMENT.progress)
  })

  it('完成率正好 50% 归入 50%～80%', () => {
    expect(generateAutoComment(2, 4, 'normal')).toBe(AUTO_COMMENT.progress)
  })

  it('完成率低于 50%', () => {
    expect(generateAutoComment(2, 5, 'normal')).toBe(AUTO_COMMENT.encourage)
  })

  it('没有任务的日期使用中性点评', () => {
    expect(generateAutoComment(0, 0, 'normal')).toBe(AUTO_COMMENT.noTask)
  })

  it.each(['sick', 'rest', 'trip', 'other'] as const)('特殊状态 %s 不生成负面点评', (status) => {
    expect(generateAutoComment(0, 4, status)).toBe(AUTO_COMMENT.special)
    expect(generateAutoComment(4, 4, status)).toBe(AUTO_COMMENT.special)
  })
})
