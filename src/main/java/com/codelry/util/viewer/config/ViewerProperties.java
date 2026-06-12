package com.codelry.util.viewer.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "viewer")
public record ViewerProperties(CacheBuildProperties cacheBuild) {

    public record CacheBuildProperties(int concurrency) {
        public CacheBuildProperties {
            if (concurrency <= 0) {
                concurrency = 32;
            }
        }
    }
}
