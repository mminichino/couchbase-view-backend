package com.codelry.util.viewer.controller;

import com.codelry.util.viewer.model.BuildCacheRequest;
import com.codelry.util.viewer.model.BuildCacheResponse;
import com.codelry.util.viewer.model.CacheStatsResponse;
import com.codelry.util.viewer.service.CacheService;
import io.micrometer.core.annotation.Timed;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/cache")
public class CacheController {

    private final CacheService cacheService;

    public CacheController(CacheService cacheService) {
        this.cacheService = cacheService;
    }

    @Timed(value = "api.cache.build", description = "Build cache from data collection")
    @PostMapping(value = "/build", produces = MediaType.APPLICATION_JSON_VALUE)
    public Mono<BuildCacheResponse> buildCache(
            @RequestBody(required = false) BuildCacheRequest request,
            @RequestParam(required = false) List<String> fields,
            @RequestParam(required = false) List<String> values
    ) {
        if (request != null && request.filters() != null && !request.filters().isEmpty()) {
            return cacheService.buildCache(request.filters());
        }
        if (fields != null && values != null) {
            if (fields.size() != values.size()) {
                return Mono.error(new IllegalArgumentException("fields and values must have the same length"));
            }
            Map<String, String> filters = new LinkedHashMap<>();
            for (int i = 0; i < fields.size(); i++) {
                filters.put(fields.get(i), values.get(i));
            }
            return cacheService.buildCache(filters);
        }
        return Mono.error(new IllegalArgumentException("Provide filters in the request body or as fields/values query parameters"));
    }

    @Timed(value = "api.cache.stats", description = "Cache document count")
    @GetMapping(value = "/stats", produces = MediaType.APPLICATION_JSON_VALUE)
    public Mono<CacheStatsResponse> stats() {
        return cacheService.getStats();
    }
}
