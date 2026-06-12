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
        ReactiveCollection dataCollection = connectionService.requireDataCollection();
        ReactiveCollection cacheCollection = connectionService.requireCacheCollection();

        long clearStart = System.nanoTime();
        return indexService.clearCacheCollection(cacheLocation)
                .doOnSuccess(v -> metricsBuilder.record("clearCache", elapsedMs(clearStart)))
                .thenMany(queryService.selectDocumentIds(dataLocation, filters))
                .flatMap(id -> copyDocument(id, dataCollection, cacheCollection, dataLocation, cacheLocation, metricsBuilder),
                        properties.cacheBuild().concurrency())
                .reduce(new CopyResult(), CopyResult::merge)
                .defaultIfEmpty(new CopyResult())
                .flatMap(result -> {
                    long indexStart = System.nanoTime();
                    return indexService.createFieldIndexes(cacheLocation, result.fields())
                            .doOnSuccess(v -> metricsBuilder.record("createIndexes", elapsedMs(indexStart)))
                            .thenReturn(result);
                })
                .map(result -> new BuildCacheResponse(
                        result.documentCount(),
                        result.fields().stream().sorted().toList(),
                        metricsBuilder.build()
                ));
    }

    public Mono<CacheStatsResponse> getStats() {
        return queryService.countDocuments(connectionService.cacheLocation())
                .map(CacheStatsResponse::new);
    }

    private Mono<CopyResult> copyDocument(
            String id,
            ReactiveCollection dataCollection,
            ReactiveCollection cacheCollection,
            CollectionLocation dataLocation,
            CollectionLocation cacheLocation,
            PerformanceMetrics.Builder metricsBuilder
    ) {
        return metrics.timed("get", dataLocation.collection(), dataCollection.get(id))
                .flatMap(dataResult -> {
                    Set<String> fields = FieldDiscovery.discoverFields(dataResult.contentAsObject());
                    return metrics.timed("upsert", cacheLocation.collection(),
                                    cacheCollection.upsert(id, dataResult.contentAsObject(), UpsertOptions.upsertOptions()))
                            .thenReturn(new CopyResult(1, fields));
                })
                .doOnSuccess(r -> metrics.incrementCounter("couchbase.documents.copied", cacheLocation.collection()));
    }

    private static long elapsedMs(long startNanos) {
        return (System.nanoTime() - startNanos) / 1_000_000;
    }

    private record CopyResult(long documentCount, Set<String> fields) {
        CopyResult() {
            this(0, Set.of());
        }

        CopyResult merge(CopyResult other) {
            var merged = new java.util.HashSet<>(fields);
            merged.addAll(other.fields);
            return new CopyResult(documentCount + other.documentCount, merged);
        }
    }
}
