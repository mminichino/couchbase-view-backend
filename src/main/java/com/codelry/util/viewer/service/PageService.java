package com.codelry.util.viewer.service;

import com.codelry.util.viewer.metrics.CouchbaseMetrics;
import com.codelry.util.viewer.model.PageResponse;
import com.codelry.util.viewer.model.PerformanceMetrics;
import com.couchbase.client.java.ReactiveCollection;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.util.List;

@Service
public class PageService {

    private final CouchbaseConnectionService connectionService;
    private final SQLQueryService queryService;
    private final CouchbaseMetrics metrics;
    private final ObjectMapper objectMapper;

    public PageService(
            CouchbaseConnectionService connectionService,
            SQLQueryService queryService,
            CouchbaseMetrics metrics,
            ObjectMapper objectMapper
    ) {
        this.connectionService = connectionService;
        this.queryService = queryService;
        this.metrics = metrics;
        this.objectMapper = objectMapper;
    }

    public Mono<PageResponse> getPage(int page, int pageSize, String sortField, boolean ascending) {
        PerformanceMetrics.Builder metricsBuilder = PerformanceMetrics.builder();
        var cacheLocation = connectionService.cacheLocation();
        ReactiveCollection cacheCollection = connectionService.requireCacheCollection();
        int safePage = Math.max(page, 1);
        int safePageSize = Math.max(pageSize, 1);
        int offset = (safePage - 1) * safePageSize;

        long countStart = System.nanoTime();
        Mono<Long> totalCount = queryService.countDocuments(cacheLocation)
                .doOnSuccess(count -> metricsBuilder.record("countDocuments", elapsedMs(countStart)));

        long queryStart = System.nanoTime();
        Flux<String> pageIds = queryService.selectPagedDocumentIds(cacheLocation, sortField, ascending, safePageSize, offset)
                .doOnComplete(() -> metricsBuilder.record("selectPageIds", elapsedMs(queryStart)));

        long fetchStart = System.nanoTime();
        Mono<List<JsonNode>> documents = pageIds
                .concatMap(id -> metrics.timed("get", cacheLocation.collection(), cacheCollection.get(id))
                        .map(result -> objectMapper.<JsonNode>valueToTree(result.contentAsObject().toMap())))
                .collectList()
                .doOnSuccess(docs -> metricsBuilder.record("fetchDocuments", elapsedMs(fetchStart)));

        return Mono.zip(totalCount, documents)
                .map(tuple -> new PageResponse(
                        safePage,
                        safePageSize,
                        sortField,
                        ascending,
                        tuple.getT1(),
                        tuple.getT2(),
                        metricsBuilder.build()
                ));
    }

    private static long elapsedMs(long startNanos) {
        return (System.nanoTime() - startNanos) / 1_000_000;
    }
}
