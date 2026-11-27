import { DB_NAME, DB_VERSION } from './db'

/**
 * 数据库迁移管理（PRD 12.3）
 *
 * 约束：
 * - 禁止通过删除数据库重新初始化来解决版本冲突。
 * - 版本升级必须保留已有用户数据（Dexie upgrade 在保留数据的前提下执行）。
 *
 * 当前版本：v1（2026-11-27，全部表一次性创建，无迁移）。
 *
 * 未来升级步骤：
 * 1. 在 schema.ts 中新增/调整类型字段。
 * 2. DB_VERSION 加 1，在 db.ts 构造器中追加
 *    version(N).stores({...}).upgrade(async (tx) => {...})。
 * 3. 在 tests/ 用 fake-indexeddb 编写迁移测试：
 *    写入旧版本数据 → 升级 → 校验数据完整保留。
 */
export const DB_INFO = { name: DB_NAME, version: DB_VERSION } as const
