-- 清掉「删知识库」留下的刷题台账（历史遗留，可选执行一次）。
--
-- 背景：KnowledgeBaseService.delete 现在会顺手清 kb_quiz_session / kb_quiz_attempt /
-- kb_skill_state；但在此之前删掉的库（例如本机 kb6）把它们留在了表里：
--   · kb_quiz_attempt 指向已被删除的题目 → 错题本/统计里出现「（题目已删除）」的空壳
--   · kb_skill_state 挂着不存在的目录节点 → 能力值表里长期有算不出来的账
--
-- 这个脚本只删「指向已不存在实体」的行，不碰任何仍然有效的作答记录。
-- 执行前建议先按下面的统计口径看一眼会影响多少行。

-- ① 先看：会影响多少
SELECT 'attempts(库已删)' AS kind, COUNT(*) AS rows_affected
FROM kb_quiz_attempt a LEFT JOIN kb_base b ON b.id = a.kb_id WHERE b.id IS NULL
UNION ALL
SELECT 'sessions(库已删)', COUNT(*)
FROM kb_quiz_session s LEFT JOIN kb_base b ON b.id = s.kb_id WHERE b.id IS NULL
UNION ALL
SELECT 'skill_state(库已删)', COUNT(*)
FROM kb_skill_state st LEFT JOIN kb_base b ON b.id = st.kb_id WHERE b.id IS NULL
UNION ALL
SELECT 'attempts(题已删)', COUNT(*)
FROM kb_quiz_attempt a LEFT JOIN kb_question q ON q.id = a.question_id WHERE q.id IS NULL;

-- ② 再删（按需取消注释，逐条执行）
-- DELETE a FROM kb_quiz_attempt a LEFT JOIN kb_base b ON b.id = a.kb_id WHERE b.id IS NULL;
-- DELETE s FROM kb_quiz_session s LEFT JOIN kb_base b ON b.id = s.kb_id WHERE b.id IS NULL;
-- DELETE st FROM kb_skill_state st LEFT JOIN kb_base b ON b.id = st.kb_id WHERE b.id IS NULL;
-- DELETE a FROM kb_quiz_attempt a LEFT JOIN kb_question q ON q.id = a.question_id WHERE q.id IS NULL;

-- ③ 删完再跑一次①，四项都应变成 0。
