package com.panel.ai.infrastructure.bailian;

import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.ResourceAccessException;

import java.util.Locale;

/**
 * 将百炼 HTTP/网络异常转为管理员可读说明（不含密钥）。
 *
 * <p>这里的措辞不是装饰：上层会按"失败原因"决定要不要重试、要不要告诉用户"稍后再看"。
 * 把 429 限流写成"检查网络、代理或防火墙"，运维会去查网络，而真正的原因是配额——
 * 排查方向从一开始就是错的；对用户则表现为"这份简历批注怎么这么少"。</p>
 */
public final class BailianFailureMessages {

    private BailianFailureMessages() {
    }

    public static String dependencyUnavailableMessage(Throwable failure) {
        if (failure == null) {
            return missingOrUnreachable();
        }
        String mapped = mapKnownFailure(failure);
        if (mapped != null) {
            return mapped;
        }
        Throwable cause = failure.getCause();
        if (cause != null && cause != failure) {
            mapped = mapKnownFailure(cause);
            if (mapped != null) {
                return mapped;
            }
        }
        return missingOrUnreachable();
    }

    private static String mapKnownFailure(Throwable failure) {
        if (failure instanceof HttpClientErrorException.Unauthorized) {
            return invalidApiKey();
        }
        if (failure instanceof HttpStatusCodeException statusError) {
            int status = statusError.getStatusCode().value();
            if (status == 401) {
                return invalidApiKey();
            }
            if (status == 429) {
                return rateLimited();
            }
            if (status >= 500) {
                return upstreamBusy(status);
            }
            // 其余 4xx 是请求本身的问题（参数/额度/模型名），重试多少次都一样，
            // 但也不该说成"网络不通"，否则永远查不到真正原因。
            return rejectedRequest(status);
        }
        if (failure instanceof ResourceAccessException) {
            return "无法连接阿里百炼服务，请检查本机网络、代理或防火墙（docs/CONFIGURATION.md）";
        }
        String message = failure.getMessage();
        if (message != null) {
            String lower = message.toLowerCase(Locale.ROOT);
            if (lower.contains("invalid_api_key") || lower.contains("incorrect api key")) {
                return invalidApiKey();
            }
            if (lower.contains("401") && lower.contains("unauthorized")) {
                return invalidApiKey();
            }
            if (lower.contains("429") || lower.contains("too many requests")
                    || lower.contains("rate limit") || lower.contains("throttl")) {
                return rateLimited();
            }
        }
        return null;
    }

    private static String invalidApiKey() {
        return "DASHSCOPE_API_KEY 无效或已失效，请在阿里云百炼控制台重新创建 API Key，"
                + "更新仓库根 .env 后重启后端（见 docs/CONFIGURATION.md）";
    }

    private static String rateLimited() {
        return "阿里百炼返回限流（429 Too Many Requests）：当前并发或每分钟调用量超出配额。"
                + "稍后会自动重试；如果持续出现，请调低 panel.interview.analysis.max-parallel-modules，"
                + "或在百炼控制台申请更高配额";
    }

    private static String upstreamBusy(int status) {
        return "阿里百炼服务端暂时不可用（HTTP " + status + "），属于上游故障，稍后会自动重试";
    }

    private static String rejectedRequest(int status) {
        return "阿里百炼拒绝了这次请求（HTTP " + status + "）：多为参数、模型名或账户额度问题，"
                + "重试无效，请对照后端日志里的请求体检查";
    }

    private static String missingOrUnreachable() {
        return "未配置或无法访问阿里百炼 AI 服务（请在 IDEA 环境变量或根目录 .env 设置 DASHSCOPE_API_KEY，"
                + "见 docs/CONFIGURATION.md）";
    }
}
