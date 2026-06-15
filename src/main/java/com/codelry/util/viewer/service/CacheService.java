package com.codelry.util.viewer.service;

import com.codelry.util.viewer.config.CollectionLocation;
import com.codelry.util.viewer.config.ViewerProperties;
import com.codelry.util.viewer.metrics.CouchbaseMetrics;
import com.codelry.util.viewer.model.BuildCacheResponse;
import com.codelry.util.viewer.model.CacheStatsResponse;
import com.codelry.util.viewer.model.PerformanceMetrics;
import com.couchbase.client.java.ReactiveCollection;
import com.couchbase.client.java.kv.UpsertOptions;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Mono;

import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.LongAdder;

@Service
public class CacheService {

    private final CouchbaseConnectionService connectionService;
    private final ViewerProperties properties;
    private final SQLQueryService queryService;
    private final IndexService indexService;
    private final CouchbaseMetrics metrics;

    public CacheService(
            CouchbaseConnectionService connectionService,
            ViewerProperties properties,
            SQLQueryService queryService,
            IndexService indexService,
            CouchbaseMetrics metrics
    ) {
        this.connectionService = connectionService;
        this.properties = properties;
        this.queryService = queryService;
        this.indexService = indexService;
        this.metrics = metrics;
    }

    public Mono<BuildCacheResponse> buildCache(Map<String, String> filters) {
        PerformanceMetrics.Builder metricsBuilder = PerformanceMetrics.builder();
        var dataLocation = connectionService.dataLocation();
        var cacheLocation = connectionService.cacheLocation();

        int concurrency = properties.cacheBuild().concurrency();
        int prefetch = properties.cacheBuild().queryPrefetch();
        Set<String> discoveredFields = ConcurrentHashMap.newKeySet();
        LongAdder copied = new LongAdder();

        long clearStart = System.nanoTime();
        return indexService.clearCacheCollection(cacheLocation)
                .doOnSuccess(v -> metricsBuilder.record("clearCache", elapsedMs(clearStart)))
                .then(Mono.defer(() -> {
                    long copyStart = System.nanoTime();
                    ReactiveCollection dataCollection = connectionService.requireDataCollection();
                    ReactiveCollection cacheCollection = connectionService.requireCacheCollection();
                    return queryService.selectDocumentIds(dataLocation, filters)
                            .flatMap(id -> copyDocument(id, dataCollection, cacheCollection, dataLocation,
                                            cacheLocation, discoveredFields, copied),
                                    concurrency, prefetch)
                            .then()
                            .doOnSuccess(v -> metricsBuilder.record("copyDocuments", elapsedMs(copyStart)));
                }))
                .then(Mono.defer(() -> {
                    long indexStart = System.nanoTime();
                    return indexService.createFieldIndexes(cacheLocation, discoveredFields)
                            .doOnSuccess(v -> metricsBuilder.record("createIndexes", elapsedMs(indexStart)));
                }))
                .then(Mono.fromSupplier(() -> new BuildCacheResponse(
                        copied.sum(),
                        discoveredFields.stream().sorted().toList(),
                        metricsBuilder.build()
                )));
    }

    public Mono<CacheStatsResponse> getStats() {
        return queryService.countDocuments(connectionService.cacheLocation())
                .map(CacheStatsResponse::new);
    }

    private Mono<Void> copyDocument(
            String id,
            ReactiveCollection dataCollection,
            ReactiveCollection cacheCollection,
            CollectionLocation dataLocation,
            CollectionLocation cacheLocation,
            Set<String> discoveredFields,
            LongAdder copied
    ) {
        return metrics.timed("get", dataLocation.collection(), dataCollection.get(id))
                .flatMap(dataResult -> {
                    var document = dataResult.contentAsObject();
                    discoveredFields.addAll(FieldDiscovery.discoverFields(document));
                    return metrics.timed("upsert", cacheLocation.collection(),
                                    cacheCollection.upsert(id, document, UpsertOptions.upsertOptions()))
                            .doOnSuccess(r -> {
                                copied.increment();
                                metrics.incrementCounter("couchbase.documents.copied", cacheLocation.collection());
                            });
                })
                .then();
    }

    private static long elapsedMs(long startNanos) {
        return (System.nanoTime() - startNanos) / 1_000_000;
    }
}
