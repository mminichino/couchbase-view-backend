package com.codelry.util.viewer.service;

import com.codelry.util.viewer.config.CollectionLocation;
import com.codelry.util.viewer.metrics.CouchbaseMetrics;
import com.couchbase.client.java.Cluster;
import com.couchbase.client.java.Bucket;
import com.couchbase.client.java.manager.collection.CollectionManager;
import com.couchbase.client.java.manager.query.CollectionQueryIndexManager;
import com.couchbase.client.java.manager.query.CreatePrimaryQueryIndexOptions;
import com.couchbase.client.java.manager.query.CreateQueryIndexOptions;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;

import java.time.Duration;
import java.util.List;
import java.util.Set;

@Service
public class IndexService {

    private static final Logger log = LoggerFactory.getLogger(IndexService.class);

    private final CouchbaseConnectionService connectionService;
    private final SQLQueryService queryService;
    private final CouchbaseMetrics metrics;

    public IndexService(
            CouchbaseConnectionService connectionService,
            SQLQueryService queryService,
            CouchbaseMetrics metrics
    ) {
        this.connectionService = connectionService;
        this.queryService = queryService;
        this.metrics = metrics;
    }

    public Mono<Void> clearCacheCollection(CollectionLocation location) {
        return prepareCollection(location)
                .then(dropAllIndexes(location))
                .then(deleteAllDocuments(location));
    }

    public Mono<Void> dropAllIndexes(CollectionLocation location) {
        return queryService.listIndexNames(location)
                .flatMapMany(Flux::fromIterable)
                .flatMap(indexName -> Mono.fromRunnable(() -> dropIndex(location, indexName))
                        .subscribeOn(Schedulers.boundedElastic()))
                .then();
    }

    public Mono<Void> createFieldIndexes(CollectionLocation location, Set<String> fields) {
        if (fields.isEmpty()) {
            return Mono.empty();
        }
        List<String> indexNames = fields.stream()
                .map(field -> "idx_cache_" + sanitizeIndexName(field))
                .toList();
        return Flux.fromIterable(fields)
                .flatMap(field -> Mono.fromRunnable(() -> createFieldIndex(location, field))
                        .subscribeOn(Schedulers.boundedElastic()))
                .then(Mono.<Void>fromRunnable(() -> {
                    CollectionQueryIndexManager indexManager = indexManager(location);
                    indexManager.watchIndexes(indexNames, Duration.ofMinutes(5));
                }).subscribeOn(Schedulers.boundedElastic()));
    }

    private Mono<Void> prepareCollection(CollectionLocation location) {
        return Mono.fromRunnable(() -> {
                    long start = System.nanoTime();
                    Cluster cluster = connectionService.requireCluster();
                    CollectionManager collections = cluster.bucket(location.bucket()).collections();
                    if (!collectionExists(collections, location)) {
                        try {
                            collections.createCollection(location.scope(), location.collection());
                        } catch (Exception e) {
                            if (!collectionExists(collections, location)) {
                                throw e;
                            }
                            log.debug("Cache collection already exists after create: {}", e.getMessage());
                        }
                    }
                    waitUntilCollectionState(collections, location, true);
                    waitUntilCollectionUsable(cluster, location);
                    metrics.recordDuration("prepare_collection", location.collection(),
                            (System.nanoTime() - start) / 1_000_000);
                })
                .subscribeOn(Schedulers.boundedElastic())
                .then();
    }

    private Mono<Void> deleteAllDocuments(CollectionLocation location) {
        return Mono.fromRunnable(() -> {
                    long start = System.nanoTime();
                    Cluster cluster = connectionService.requireCluster();
                    ensurePrimaryIndex(location);
                    cluster.query("DELETE FROM " + location.keyspace());
                    metrics.recordDuration("clear_documents", location.collection(),
                            (System.nanoTime() - start) / 1_000_000);
                })
                .subscribeOn(Schedulers.boundedElastic())
                .then();
    }

    private void dropIndex(CollectionLocation location, String indexName) {
        if (indexName.startsWith("#")) {
            return;
        }
        long start = System.nanoTime();
        CollectionQueryIndexManager indexManager = indexManager(location);
        try {
            indexManager.dropIndex(indexName);
            log.info("Dropped index {} on {}", indexName, location.keyspace());
        } catch (Exception e) {
            log.warn("Failed to drop index {}: {}", indexName, e.getMessage());
        }
        metrics.recordDuration("drop_index", location.collection(), (System.nanoTime() - start) / 1_000_000);
    }

    private void createFieldIndex(CollectionLocation location, String field) {
        long start = System.nanoTime();
        String indexName = "idx_cache_" + sanitizeIndexName(field);
        CollectionQueryIndexManager indexManager = indexManager(location);
        try {
            indexManager.createIndex(
                    indexName,
                    List.of(field),
                    CreateQueryIndexOptions.createQueryIndexOptions().ignoreIfExists(true)
            );
            log.info("Created index {} on field {} for {}", indexName, field, location.keyspace());
        } catch (Exception e) {
            log.warn("Failed to create index {} on field {}: {}", indexName, field, e.getMessage());
        }
        metrics.recordDuration("create_index", location.collection(), (System.nanoTime() - start) / 1_000_000);
    }

    private void ensurePrimaryIndex(CollectionLocation location) {
        CollectionQueryIndexManager indexManager = indexManager(location);
        indexManager.createPrimaryIndex(
                CreatePrimaryQueryIndexOptions.createPrimaryQueryIndexOptions().ignoreIfExists(true)
        );
        indexManager.watchIndexes(List.of("#primary"), Duration.ofMinutes(5));
    }

    private CollectionQueryIndexManager indexManager(CollectionLocation location) {
        Cluster cluster = connectionService.requireCluster();
        Bucket bucket = cluster.bucket(location.bucket());
        return bucket.scope(location.scope()).collection(location.collection()).queryIndexes();
    }

    private static void waitUntilCollectionState(
            CollectionManager collections,
            CollectionLocation location,
            boolean expectedExists
    ) {
        long deadline = System.nanoTime() + Duration.ofSeconds(30).toNanos();
        while (System.nanoTime() < deadline) {
            if (collectionExists(collections, location) == expectedExists) {
                return;
            }
            sleepBriefly();
        }
        throw new IllegalStateException("Timed out waiting for collection " + location.keyspace()
                + " exists=" + expectedExists);
    }

    private static boolean collectionExists(CollectionManager collections, CollectionLocation location) {
        return collections.getAllScopes().stream()
                .filter(scope -> scope.name().equals(location.scope()))
                .flatMap(scope -> scope.collections().stream())
                .anyMatch(collection -> collection.name().equals(location.collection()));
    }

    private static void waitUntilCollectionUsable(Cluster cluster, CollectionLocation location) {
        var collection = cluster.bucket(location.bucket())
                .scope(location.scope())
                .collection(location.collection());
        long deadline = System.nanoTime() + Duration.ofSeconds(30).toNanos();
        while (System.nanoTime() < deadline) {
            try {
                collection.exists("__cache_build_collection_ready_probe__");
                return;
            } catch (Exception e) {
                sleepBriefly();
            }
        }
        throw new IllegalStateException("Timed out waiting for collection " + location.keyspace() + " to become usable");
    }

    private static void sleepBriefly() {
        try {
            Thread.sleep(200);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted while waiting for collection metadata", e);
        }
    }

    private static String sanitizeIndexName(String field) {
        return field.replaceAll("[^a-zA-Z0-9_]", "_");
    }
}
