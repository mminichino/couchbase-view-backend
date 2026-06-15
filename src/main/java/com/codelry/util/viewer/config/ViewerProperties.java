package com.codelry.util.viewer.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "viewer")
public record ViewerProperties(CacheBuildProperties cacheBuild) {

    public ViewerProperties {
        if (cacheBuild == null) {
            cacheBuild = new CacheBuildProperties(0, 0, 0);
        }
    }

    /**
     * Tunables for the cache build pipeline.
     *
     * @param concurrency   number of documents copied in-flight concurrently
     * @param kvConnections number of KV sockets opened per node (raises IO parallelism)
     * @param queryPrefetch number of streamed query rows buffered ahead of the copy stage
     */
    public record CacheBuildProperties(int concurrency, int kvConnections, int queryPrefetch) {
        public CacheBuildProperties {
            if (concurrency <= 0) {
                concurrency = 256;
            }
            if (kvConnections <= 0) {
                kvConnections = 4;
            }
            if (queryPrefetch <= 0) {
                queryPrefetch = 512;
            }
        }
    }
}
