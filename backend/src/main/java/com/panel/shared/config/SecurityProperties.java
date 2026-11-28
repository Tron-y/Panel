package com.panel.shared.config;

import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.EnvironmentAware;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Locale;

/**
 * 安全相关配置（JWT 签发参数）。
 *
 * <p>启动即校验，且分两档：</p>
 * <ul>
 *   <li>任何环境都要求 secret 至少 256 bit；</li>
 *   <li><b>非 dev profile</b> 下，示例密钥直接拒绝启动。</li>
 * </ul>
 *
 * <p>为什么要把"示例密钥"单独挡掉：仓库里的默认值是可读的明文，
 * 而校验原来只看长度——{@code CHANGE_ME} 这类占位符恰好够长，照样能启动。
 * 一旦线上用了它，任何拿到源码的人都能离线伪造任意身份（含角色、租户、权限），
 * 鉴权体系整体失效。这种错误必须是"起不来"，而不是"跑得挺好但门是开的"。</p>
 */
@Component
@ConfigurationProperties(prefix = "panel.security")
public class SecurityProperties implements EnvironmentAware {

    private static final Logger log = LoggerFactory.getLogger(SecurityProperties.class);

    private Environment environment;

    private Jwt jwt = new Jwt("Panel", "", Duration.ofMinutes(15), Duration.ofDays(7));

    @Override
    public void setEnvironment(Environment environment) {
        this.environment = environment;
    }

    public Jwt getJwt() {
        return jwt;
    }

    public void setJwt(Jwt jwt) {
        this.jwt = jwt;
    }

    @PostConstruct
    void validateOnStartup() {
        jwt.validate();
        if (isDevLike()) {
            if (jwt.looksLikePlaceholder()) {
                log.warn("JWT secret 仍是仓库里的示例值，仅限本地开发使用；"
                        + "部署到任何共享环境前请通过 JWT_SECRET 覆盖（例如 openssl rand -base64 48）");
            }
            return;
        }
        jwt.rejectPlaceholderSecret();
    }

    /**
     * 当前是否跑在本地开发 profile 上。
     *
     * <p>没有 Environment（纯单测直接 new 出来）按开发处理：
     * 单测不该因为没配密钥而起不来。</p>
     */
    private boolean isDevLike() {
        if (environment == null) {
            return true;
        }
        return containsDev(environment.getActiveProfiles()) || containsDev(environment.getDefaultProfiles());
    }

    private static boolean containsDev(String[] profiles) {
        if (profiles == null) {
            return false;
        }
        for (String profile : profiles) {
            if ("dev".equalsIgnoreCase(profile)) {
                return true;
            }
        }
        return false;
    }

    public record Jwt(String issuer, String secret, Duration accessTtl, Duration refreshTtl) {

        /** 仓库默认值里出现的标记词：命中即视为"示例密钥"。 */
        private static final String[] PLACEHOLDER_MARKERS = {
                "change-me", "change_me", "changeme", "change-it", "please-change",
                "your-secret", "your_secret", "placeholder", "example-secret", "todo-secret"
        };

        public void validate() {
            int secretBytes = secret == null ? 0 : secret.getBytes(StandardCharsets.UTF_8).length;
            if (secretBytes < 32) {
                throw new IllegalStateException("JWT secret must be at least 256 bits (32 UTF-8 bytes)");
            }
        }

        /** secret 是否是示例值（长度合规但内容可猜）。 */
        public boolean looksLikePlaceholder() {
            if (secret == null || secret.isBlank()) {
                return true;
            }
            String value = secret.toLowerCase(Locale.ROOT);
            for (String marker : PLACEHOLDER_MARKERS) {
                if (value.contains(marker)) {
                    return true;
                }
            }
            return false;
        }

        /** 非开发环境调用：示例密钥直接中止启动。 */
        public void rejectPlaceholderSecret() {
            if (!looksLikePlaceholder()) {
                return;
            }
            throw new IllegalStateException("""
                    JWT secret 仍是仓库里的示例值，拒绝启动。
                    生产环境请通过环境变量提供随机密钥，例如：
                      openssl rand -base64 48   →  JWT_SECRET=<结果>
                    服务端不会替你生成或回退，因为一个可猜的签名密钥等于没有鉴权。""");
        }
    }
}
