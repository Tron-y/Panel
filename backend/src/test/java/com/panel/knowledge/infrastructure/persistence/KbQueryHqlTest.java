package com.panel.knowledge.infrastructure.persistence;

import com.panel.knowledge.domain.model.KbQuestion;
import com.panel.knowledge.domain.model.KbQuizAttempt;
import com.panel.knowledge.domain.model.KbQuizSession;
import org.hibernate.Session;
import org.hibernate.SessionFactory;
import org.hibernate.boot.Metadata;
import org.hibernate.boot.MetadataSources;
import org.hibernate.boot.registry.StandardServiceRegistry;
import org.hibernate.boot.registry.StandardServiceRegistryBuilder;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;

/**
 * 手写的 HQL 必须能被 Hibernate 解析。
 *
 * <p>题库的检索语句是拼串出来的（{@code KbQuestionStore.search} 的 where 子句随筛选条件变化），
 * 拼错了不会被编译器发现，只会在用户点搜索的那一刻炸在运行时。别的测试都摸不到这一层，
 * 所以这里单独把它们过一遍：只构建元数据 + 建 {@code createQuery}，不开事务、不执行 SQL，
 * 因此不需要数据库，也不碰任何真实数据。</p>
 *
 * <p>带上来的是三条本轮新写的语句：题目检索、会话续接、删库清台账。</p>
 */
class KbQueryHqlTest {

    private static SessionFactory factory;

    @BeforeAll
    static void boot() {
        StandardServiceRegistry registry = new StandardServiceRegistryBuilder()
                .applySetting("hibernate.dialect", "org.hibernate.dialect.MySQLDialect")
                // 不连库：只需要元数据来把 HQL 翻成 SQM
                .applySetting("hibernate.boot.allow_jdbc_metadata_access", "false")
                .applySetting("hibernate.connection.provider_class",
                        "org.hibernate.engine.jdbc.connections.internal.UserSuppliedConnectionProviderImpl")
                .build();
        Metadata metadata = new MetadataSources(registry)
                .addAnnotatedClass(KbQuestion.class)
                .addAnnotatedClass(KbQuizSession.class)
                .addAnnotatedClass(KbQuizAttempt.class)
                .buildMetadata();
        factory = metadata.buildSessionFactory();
    }

    @AfterAll
    static void close() {
        if (factory != null) {
            factory.close();
        }
    }

    @Test
    void questionSearchParses() {
        String hql = "select q from KbQuestion q where q.kbId = :kbId"
                + " and q.difficulty = :difficulty"
                + " and q.company = :company"
                + " and (locate(lower(q.stem), :keyword) > 0"
                + " or locate(coalesce(lower(q.tagsJson), ''), :keyword) > 0)"
                + " order by q.id desc";
        try (Session session = factory.openSession()) {
            assertDoesNotThrow(() -> session.createQuery(hql, KbQuestion.class));
        }
    }

    @Test
    void questionSearchWithoutFiltersParses() {
        try (Session session = factory.openSession()) {
            assertDoesNotThrow(() -> session.createQuery(
                    "select q from KbQuestion q where q.kbId = :kbId order by q.id desc", KbQuestion.class));
        }
    }

    @Test
    void questionCountParses() {
        String hql = "select count(q) from KbQuestion q where q.kbId = :kbId"
                + " and (locate(lower(q.stem), :keyword) > 0"
                + " or locate(coalesce(lower(q.tagsJson), ''), :keyword) > 0)";
        try (Session session = factory.openSession()) {
            assertDoesNotThrow(() -> session.createQuery(hql, Long.class));
        }
    }

    @Test
    void companyFacetsParse() {
        String hql = "select distinct q.company from KbQuestion q where q.kbId = :kbId "
                + "and q.company is not null and q.company <> '' order by q.company asc";
        try (Session session = factory.openSession()) {
            assertDoesNotThrow(() -> session.createQuery(hql, String.class));
        }
    }

    @Test
    void latestRunningSessionParses() {
        String hql = "select s from KbQuizSession s where s.userId = :userId and s.kbId = :kbId "
                + "and s.status = 'RUNNING' order by s.startedAt desc";
        try (Session session = factory.openSession()) {
            assertDoesNotThrow(() -> session.createQuery(hql, KbQuizSession.class).setMaxResults(1));
        }
    }

    @Test
    void deleteByKbParses() {
        try (Session session = factory.openSession()) {
            assertDoesNotThrow(() -> {
                session.createQuery("delete from KbQuizAttempt a where a.kbId = :kbId");
                session.createQuery("delete from KbQuizSession s where s.kbId = :kbId");
            });
        }
    }

    /**
     * 反向对照：不存在的字段必须当场被拒（Hibernate 6 走 {@code SemanticQueryBuilder}，
     * 抛 {@link IllegalArgumentException}）。
     *
     * <p>如果哪天 {@code createQuery} 变成惰性存字符串（不解析），上面五个「能解析」的断言会全变成空壳，
     * 永远绿着却什么都没验证。这条测试守着它们的牙齿。</p>
     */
    @Test
    void brokenHqlIsRejected() {
        try (Session session = factory.openSession()) {
            assertThrows(IllegalArgumentException.class, () -> session.createQuery(
                    "select q from KbQuestion q where q.noSuchProperty = :x", KbQuestion.class));
        }
    }
}
