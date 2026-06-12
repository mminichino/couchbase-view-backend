package com.codelry.util.viewer.controller;

import com.codelry.util.viewer.config.CollectionLocation;
import com.codelry.util.viewer.model.IndexedFieldsResponse;
import com.codelry.util.viewer.service.CouchbaseConnectionService;
import com.codelry.util.viewer.service.SQLQueryService;
import io.micrometer.core.annotation.Timed;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

@RestController
@RequestMapping("/api/indexes")
public class IndexController {

    private final CouchbaseConnectionService connectionService;
    private final SQLQueryService queryService;

    public IndexController(CouchbaseConnectionService connectionService, SQLQueryService queryService) {
        this.connectionService = connectionService;
        this.queryService = queryService;
    }

    @Timed(value = "api.indexes.data", description = "List indexed fields on the data collection")
    @GetMapping(value = "/data", produces = MediaType.APPLICATION_JSON_VALUE)
    public Mono<IndexedFieldsResponse> dataIndexes() {
        CollectionLocation location = connectionService.dataLocation();
        return queryService.listIndexedFields(location)
                .map(IndexedFieldsResponse::new);
    }
}
