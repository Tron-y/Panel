-- 流水表的查询索引。
--
-- ai_usage_record 与 sys_operation_audit 都是只增不减的账单/审计表，
-- 而用量看板和审计页都在按「租户 + 时间区间」过滤并倒序取最新：
-- 没有索引时随数据量线性退化成全表扫 + 文件排序。
-- 建表时（V1）这两张表只带了主键，这里补上。
--
-- 用 IF NOT EXISTS 语义的写法不存在于 MySQL 的 ADD INDEX，
-- 所以放在独立迁移里，只执行一次；重复执行由 Flyway 校验和挡住。

ALTER TABLE `ai_usage_record`
    ADD KEY `idx_ai_usage_tenant_time` (`tenant_id`, `created_at`),
    ADD KEY `idx_ai_usage_user_time` (`user_id`, `created_at`),
    ADD KEY `idx_ai_usage_feature_time` (`feature`, `created_at`);

ALTER TABLE `sys_operation_audit`
    ADD KEY `idx_audit_tenant_time` (`tenant_id`, `created_at`),
    ADD KEY `idx_audit_actor_time` (`actor_id`, `created_at`),
    ADD KEY `idx_audit_resource` (`resource_type`, `resource_id`);
