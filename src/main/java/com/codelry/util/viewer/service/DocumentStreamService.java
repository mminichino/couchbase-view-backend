package com.codelry.util.viewer.service;

import com.codelry.util.viewer.config.CollectionLocation;
import com.codelry.util.viewer.config.ViewerProperties;
import com.codelry.util.viewer.metrics.CouchbaseMetrics;
import com.codelry.util.viewer.model.DocumentStreamMessage;
import com.codelry.util.viewer.model.PerformanceMetrics;
import com.couchbase.client.java.ReactiveCollection;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.LongAdder;

/**
 * Streams matching documents directly to the client as NDJSON instead of copying
 * them into a server-side cache collection. It keeps the same philosophy as the
 * old cache build: resolve all matching document IDs with a single N1QL query,
 * then fan out asynchronous KV {@code get} operations and emit each document as
 * soon as it is retrieved. The browser persists the stream into IndexedDB.
 */
@Service
public class DocumentStreamService {

    private final CouchbaseConnectionService connectionService;
    private final ViewerProperties properties;
    private final SQLQueryService queryService;
    private final CouchbaseMetrics metrics;
    private final ObjectMapper objectMapper;

    public DocumentStreamService(
            CouchbaseConnectionService connectionService,
            ViewerProperties properties,
            SQLQueryService queryService,
            CouchbaseMetrics metrics,
            ObjectMapper objectMapper
    ) {
        this.connectionService = connectionService;
        this.properties = properties;
        this.queryService = queryService;
        this.metrics = metrics;
        this.objectMapper = objectMapper;
    }

    public Flux<DocumentStreamMessage> streamDocuments(Map<String, String> filters) {
        CollectionLocation dataLocation = connectionService.dataLocation();
        ReactiveCollection dataCollection = connectionService.requireDataCollection();

        int concurrency = properties.cacheBuild().concurrency();
        int prefetch = properties.cacheBuild().queryPrefetch();

        PerformanceMetrics.Builder metricsBuilder = PerformanceMetrics.builder();
        long queryStart = System.nanoTime();

        Mono<List<String>> idsMono = queryService.selectDocumentIds(dataLocation, filters)
                .collectList()
                .doOnSuccess(ids -> metricsBuilder.record("queryIds", elapsedMs(queryStart)));
        Mono<List<String>> fieldsMono = queryService.listIndexedFields(dataLocation);

        return Mono.zip(idsMono, fieldsMono)
                .flatMapMany(tuple -> {
                    List<String> ids = tuple.getT1();
                    List<String> indexedFields = tuple.getT2();
                    long fetchStart = System.nanoTime();
                    LongAdder streamed = new LongAdder();

                    Flux<DocumentStreamMessage> documents = Flux.fromIterable(ids)
                            .flatMap(id -> fetchDocument(id, dataCollection, dataLocation, streamed),
                                    concurrency, prefetch);

                    Mono<DocumentStreamMessage> end = Mono.fromSupplier(() -> {
                        metricsBuilder.record("fetchDocuments", elapsedMs(fetchStart));
                        return DocumentStreamMessage.end(streamed.sum(), metricsBuilder.build());
                    });

                    return Flux.concat(
                            Flux.just(DocumentStreamMessage.meta(ids.size(), indexedFields)),
                            documents,
                            end
                    );
                });
    }

    private Mono<DocumentStreamMessage> fetchDocument(
            String id,
            ReactiveCollection dataCollection,
            CollectionLocation dataLocation,
            LongAdder streamed
    ) {
        return metrics.timed("get", dataLocation.collection(), dataCollection.get(id))
                .map(result -> {
                    JsonNode document = objectMapper.valueToTree(result.contentAsObject().toMap());
                    streamed.increment();
                    metrics.incrementCounter("couchbase.documents.streamed", dataLocation.collection());
                    return DocumentStreamMessage.doc(id, document);
                });
    }

    private static long elapsedMs(long startNanos) {
        return (System.nanoTime() - startNanos) / 1_000_000;
    }
}
