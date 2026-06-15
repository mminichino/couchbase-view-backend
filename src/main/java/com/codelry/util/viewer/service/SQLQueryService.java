package com.codelry.util.viewer.service;

import com.codelry.util.viewer.config.CollectionLocation;
import com.codelry.util.viewer.metrics.CouchbaseMetrics;
import com.couchbase.client.java.Cluster;
import com.couchbase.client.java.json.JsonArray;
import com.couchbase.client.java.json.JsonObject;
import com.couchbase.client.java.query.QueryOptions;
import com.couchbase.client.java.query.QueryResult;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;

@Service
public class SQLQueryService {

    private final CouchbaseConnectionService connectionService;
    private final CouchbaseMetrics metrics;

    public SQLQueryService(CouchbaseConnectionService connectionService, CouchbaseMetrics metrics) {
        this.connectionService = connectionService;
        this.metrics = metrics;
    }

    public Flux<String> selectDocumentIds(CollectionLocation location, Map<String, String> filters) {
        String statement = buildSelectIdsStatement(location, filters);
        return executeQuery(location, "select_ids", statement, filterParameters(filters))
                .flatMapMany(result -> Flux.fromIterable(result.rowsAs(String.class)));
    }

    public Flux<String> selectPagedDocumentIds(
            CollectionLocation location,
            String sortField,
            boolean ascending,
            int limit,
            int offset
    ) {
        String order = ascending ? "ASC" : "DESC";
        String statement = """
                SELECT RAW META().id
                FROM %s
                ORDER BY `%s` %s
                LIMIT $limit OFFSET $offset
                """.formatted(location.keyspace(), escapeIdentifier(sortField), order);

        return executeQuery(location, "select_page_ids", statement, Map.of("limit", limit, "offset", offset))
                .flatMapMany(result -> Flux.fromIterable(result.rowsAs(String.class)));
    }

    public Mono<Long> countDocuments(CollectionLocation location) {
        String statement = "SELECT COUNT(*) AS count FROM " + location.keyspace();
        return executeQuery(location, "count", statement, Map.of())
                .map(result -> {
                    JsonObject row = result.rowsAsObject().get(0);
                    return row.getLong("count");
                });
    }

    public Mono<List<String>> listIndexedFields(CollectionLocation location) {
        String statement = """
                SELECT RAW index_key
                FROM system:indexes
                WHERE bucket_id = $bucket
                  AND scope_id = $scope
                  AND keyspace_id = $collection
                """;
        Map<String, Object> params = Map.of(
                "bucket", location.bucket(),
                "scope", location.scope(),
                "collection", location.collection()
        );
        return executeQuery(location, "list_indexed_fields", statement, params)
                .map(result -> {
                    LinkedHashSet<String> fields = new LinkedHashSet<>();
                    for (JsonArray indexKey : result.rowsAs(JsonArray.class)) {
                        if (indexKey == null) {
                            continue;
                        }
                        for (Object key : indexKey.toList()) {
                            if (key != null) {
                                fields.add(normalizeIndexKey(key.toString()));
                            }
                        }
                    }
                    return new ArrayList<>(fields);
                });
    }

    public Mono<List<String>> listIndexNames(CollectionLocation location) {
        String statement = """
                SELECT RAW name
                FROM system:indexes
                WHERE bucket_id = $bucket
                  AND scope_id = $scope
                  AND keyspace_id = $collection
                """;
        Map<String, Object> params = Map.of(
                "bucket", location.bucket(),
                "scope", location.scope(),
                "collection", location.collection()
        );
        return executeQuery(location, "list_indexes", statement, params)
                .map(result -> new ArrayList<>(result.rowsAs(String.class)));
    }

    private Mono<QueryResult> executeQuery(
            CollectionLocation location,
            String operation,
            String statement,
            Map<String, Object> parameters
    ) {
        return Mono.fromCallable(() -> {
                    Cluster cluster = connectionService.requireCluster();
                    long start = System.nanoTime();
                    QueryResult result = cluster.query(statement, QueryOptions.queryOptions().parameters(JsonObject.from(parameters)));
                    metrics.recordDuration(operation, location.collection(), (System.nanoTime() - start) / 1_000_000);
                    return result;
                })
                .subscribeOn(Schedulers.boundedElastic());
    }

    static String buildSelectIdsStatement(CollectionLocation location, Map<String, String> filters) {
        StringBuilder where = new StringBuilder();
        int index = 0;
        for (Map.Entry<String, String> filter : filters.entrySet()) {
            if (index++ > 0) {
                where.append(" AND ");
            }
            String field = "`" + escapeIdentifier(filter.getKey()) + "`";
            where.append('(')
                    .append(field).append(" = $filter_").append(index)
                    .append(" OR ")
                    .append(field).append(" = $filter_string_").append(index)
                    .append(')');
        }

        String whereClause = filters.isEmpty() ? "" : " WHERE " + where;
        return "SELECT RAW META().id FROM " + location.keyspace() + whereClause;
    }

    static Map<String, Object> filterParameters(Map<String, String> filters) {
        JsonObject params = JsonObject.create();
        int index = 0;
        for (Map.Entry<String, String> filter : filters.entrySet()) {
            String value = filter.getValue().trim();
            params.put("filter_" + (++index), typedFilterValue(value));
            params.put("filter_string_" + index, value);
        }
        return params.toMap();
    }

    private static Object typedFilterValue(String value) {
        if ("true".equalsIgnoreCase(value) || "false".equalsIgnoreCase(value)) {
            return Boolean.parseBoolean(value);
        }
        try {
            return Integer.parseInt(value);
        } catch (NumberFormatException ignored) {
            // Try wider/decimal numeric forms below.
        }
        try {
            return Long.parseLong(value);
        } catch (NumberFormatException ignored) {
            // Try decimal numeric forms below.
        }
        try {
            return Double.parseDouble(value);
        } catch (NumberFormatException ignored) {
            return value;
        }
    }

    static String escapeIdentifier(String identifier) {
        return identifier.replace("`", "``");
    }

    static String normalizeIndexKey(String indexKey) {
        String key = indexKey.trim();
        while (key.startsWith("(") && key.endsWith(")")) {
            key = key.substring(1, key.length() - 1).trim();
        }
        boolean descending = key.toUpperCase().endsWith(" DESC") || key.toUpperCase().endsWith(" ASC");
        if (descending) {
            key = key.substring(0, key.lastIndexOf(' ')).trim();
        }
        if (key.startsWith("`") && key.endsWith("`")) {
            key = key.substring(1, key.length() - 1).replace("``", "`");
        }
        return key;
    }
}
