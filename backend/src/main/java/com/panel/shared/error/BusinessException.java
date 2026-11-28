package com.panel.shared.error;

import java.util.Objects;

public class BusinessException extends RuntimeException {

    private final ErrorCode errorCode;

    public BusinessException(ErrorCode errorCode) {
        this(errorCode, errorCode.message());
    }

    public BusinessException(ErrorCode errorCode, String internalMessage) {
        super(internalMessage);
        this.errorCode = Objects.requireNonNull(errorCode, "errorCode");
    }

    /**
     * 带上原始异常。
     *
     * <p>上游要按失败类型分流（限流可以退避重试，参数错误重试多少次都一样），
     * 而 {@code getMessage()} 只剩一句给人看的话。把 cause 留着，
     * 调用方才能自己判断——否则只能靠匹配字符串，而字符串文案随时会改。</p>
     */
    public BusinessException(ErrorCode errorCode, String internalMessage, Throwable cause) {
        super(internalMessage, cause);
        this.errorCode = Objects.requireNonNull(errorCode, "errorCode");
    }

    public ErrorCode errorCode() {
        return errorCode;
    }
}
