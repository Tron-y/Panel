package com.panel.knowledge.api.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

/**
 * 开一组题：size 缺省 5，最多 20。
 *
 * @param scope 抽题范围：{@code RANDOM}（默认，整库分层加权）或 {@code WRONG}
 *              （只从错题本里抽）。写错值按参数错误处理，不静默退回随机——
 *              用户点了「只练错题」却抽到新题，比报错更让人困惑。
 */
public record StartQuizRequest(
        @Min(value = 1, message = "至少抽 1 道题")
        @Max(value = 20, message = "一次最多 20 道题")
        Integer size,
        String scope) {
}
