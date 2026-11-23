package com.panel.knowledge.infrastructure.persistence;

import com.panel.knowledge.domain.model.KbQuestion;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** 题库读写：题目按文档整体替换，保证重试幂等。 */
@Repository
public class KbQuestionStore {

    @PersistenceContext
    private EntityManager em;

    @Transactional
    public void replaceByDocument(Long documentId, List<KbQuestion> questions) {
        em.createQuery("delete from KbQuestion q where q.documentId = :documentId")
                .setParameter("documentId", documentId)
                .executeUpdate();
        for (KbQuestion question : questions) {
            em.persist(question);
        }
        em.flush();
    }

    @Transactional
    public void deleteByDocument(Long documentId) {
        em.createQuery("delete from KbQuestion q where q.documentId = :documentId")
                .setParameter("documentId", documentId)
                .executeUpdate();
    }

    @Transactional(readOnly = true)
    public List<KbQuestion> findByDocumentId(Long documentId) {
        return em.createQuery("select q from KbQuestion q where q.documentId = :documentId order by q.id",
                        KbQuestion.class)
                .setParameter("documentId", documentId)
                .getResultList();
    }

    @Transactional(readOnly = true)
    public List<KbQuestion> findByChunkIds(Collection<Long> chunkIds) {
        if (chunkIds == null || chunkIds.isEmpty()) {
            return List.of();
        }
        return em.createQuery("select q from KbQuestion q where q.chunkId in :chunkIds", KbQuestion.class)
                .setParameter("chunkIds", chunkIds)
                .getResultList();
    }

    @Transactional(readOnly = true)
    public List<KbQuestion> findByKb(Long kbId, int limit, int offset) {        return em.createQuery("select q from KbQuestion q where q.kbId = :kbId order by q.id desc",
                        KbQuestion.class)
                .setParameter("kbId", kbId)
                .setFirstResult(Math.max(0, offset))
                .setMaxResults(Math.max(1, Math.min(200, limit)))
                .getResultList();
    }

    /**
     * 题库浏览的检索：关键词（题干 / 标签）+ 难度 + 公司，全库过滤后再分页。
     *
     * <p>过滤必须在库里做：前端原来只拿到第一页 100 条再本地搜，652 道题的库有 552 道搜不到，
     * 用户看到的是"有 652 题但搜不出来"。</p>
     */
    @Transactional(readOnly = true)
    public List<KbQuestion> search(Long kbId, String keyword, String difficulty, String company,
                                   int limit, int offset) {
        Map<String, Object> params = new LinkedHashMap<>();
        String jpql = "select q from KbQuestion q where " + whereClause(kbId, keyword, difficulty, company, params)
                + " order by q.id desc";
        var query = em.createQuery(jpql, KbQuestion.class)
                .setFirstResult(Math.max(0, offset))
                .setMaxResults(Math.max(1, Math.min(200, limit)));
        params.forEach(query::setParameter);
        return query.getResultList();
    }

    @Transactional(readOnly = true)
    public long countSearch(Long kbId, String keyword, String difficulty, String company) {
        Map<String, Object> params = new LinkedHashMap<>();
        String jpql = "select count(q) from KbQuestion q where "
                + whereClause(kbId, keyword, difficulty, company, params);
        var query = em.createQuery(jpql, Long.class);
        params.forEach(query::setParameter);
        Long count = query.getSingleResult();
        return count == null ? 0 : count;
    }

    /** 公司下拉的候选：这个库里真实出现过的值（不是从第一页凑出来的）。 */
    @Transactional(readOnly = true)
    public List<String> findCompanies(Long kbId) {
        return em.createQuery("select distinct q.company from KbQuestion q where q.kbId = :kbId "
                        + "and q.company is not null and q.company <> '' order by q.company asc", String.class)
                .setParameter("kbId", kbId)
                .getResultList();
    }

    private static String whereClause(Long kbId, String keyword, String difficulty, String company,
                                      Map<String, Object> params) {
        StringBuilder where = new StringBuilder("q.kbId = :kbId");
        params.put("kbId", kbId);
        if (difficulty != null && !difficulty.isBlank()) {
            where.append(" and q.difficulty = :difficulty");
            params.put("difficulty", difficulty.trim().toUpperCase(Locale.ROOT));
        }
        if (company != null && !company.isBlank()) {
            where.append(" and q.company = :company");
            params.put("company", company.trim());
        }
        if (keyword != null && !keyword.isBlank()) {
            // 题干与标签一起搜：标签也是用户会输的关键词（"Redis""并发"）。
            //
            // 用 locate 而不是 like：like 需要转义 % _ \，用户输 "100%" 就会退化成通配符。
            // 注意 HQL 的 locate 参数顺序和 SQL 相反：HQL 是 locate(被搜的串, 要找的串)，
            // 等价 SQL 才是 LOCATE(要找的串, 被搜的串)。写反了不报错，只是永远返回 0。
            where.append(" and (locate(lower(q.stem), :keyword) > 0"
                    + " or locate(coalesce(lower(q.tagsJson), ''), :keyword) > 0)");
            params.put("keyword", keyword.trim().toLowerCase(Locale.ROOT));
        }
        return where.toString();
    }

    /** 抽题用：整个题库读进内存再分层；单库上限 2 万题，超出请先拆库。 */
    @Transactional(readOnly = true)
    public List<KbQuestion> findAllByKb(Long kbId) {
        return em.createQuery("select q from KbQuestion q where q.kbId = :kbId order by q.id asc",
                        KbQuestion.class)
                .setParameter("kbId", kbId)
                .setMaxResults(20_000)
                .getResultList();
    }

    @Transactional(readOnly = true)
    public long countByKb(Long kbId) {
        Long count = em.createQuery("select count(q) from KbQuestion q where q.kbId = :kbId", Long.class)
                .setParameter("kbId", kbId)
                .getSingleResult();
        return count == null ? 0 : count;
    }

    @Transactional(readOnly = true)
    public List<Long> findIdsByKb(Long kbId) {
        return em.createQuery("select q.id from KbQuestion q where q.kbId = :kbId order by q.id desc", Long.class)
                .setParameter("kbId", kbId)
                .getResultList();
    }

    @Transactional(readOnly = true)
    public List<KbQuestion> findByIds(Collection<Long> ids) {
        if (ids == null || ids.isEmpty()) {
            return List.of();
        }
        return em.createQuery("select q from KbQuestion q where q.id in :ids order by q.id desc",
                        KbQuestion.class)
                .setParameter("ids", ids)
                .getResultList();
    }

    @Transactional(readOnly = true)
    public KbQuestion findById(Long id) {
        return em.find(KbQuestion.class, id);
    }
}
