package com.codelry.util.viewer.controller;

import com.codelry.util.viewer.model.BuildCacheRequest;
import com.codelry.util.viewer.model.DocumentStreamMessage;
import com.codelry.util.viewer.service.DocumentStreamService;
import io.micrometer.core.annotation.Timed;
import jakarta.validation.Valid;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Flux;

@RestController
@RequestMapping("/api/stream")
public class StreamController {

    private final DocumentStreamService streamService;

    public StreamController(DocumentStreamService streamService) {
        this.streamService = streamService;
    }

    @Timed(value = "api.stream.documents", description = "Stream matching documents as NDJSON")
    @PostMapping(value = "/documents", consumes = MediaType.APPLICATION_JSON_VALUE, produces = MediaType.APPLICATION_NDJSON_VALUE)
    public Flux<DocumentStreamMessage> streamDocuments(@Valid @RequestBody BuildCacheRequest request) {
        return streamService.streamDocuments(request.filters());
    }
}
