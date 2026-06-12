package com.codelry.util.viewer.controller;

import com.codelry.util.viewer.model.ConnectRequest;
import com.codelry.util.viewer.model.ConnectionStatusResponse;
import com.codelry.util.viewer.service.CouchbaseConnectionService;
import io.micrometer.core.annotation.Timed;
import jakarta.validation.Valid;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

@RestController
@RequestMapping("/api")
public class ConnectionController {

    private final CouchbaseConnectionService connectionService;

    public ConnectionController(CouchbaseConnectionService connectionService) {
        this.connectionService = connectionService;
    }

    @Timed(value = "api.connect", description = "Connect to Couchbase")
    @PostMapping(value = "/connect", consumes = MediaType.APPLICATION_JSON_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    public Mono<ConnectionStatusResponse> connect(@Valid @RequestBody ConnectRequest request) {
        return connectionService.connect(request);
    }

    @Timed(value = "api.connection.status", description = "Couchbase connection status")
    @GetMapping(value = "/connection/status", produces = MediaType.APPLICATION_JSON_VALUE)
    public Mono<ConnectionStatusResponse> status() {
        return Mono.fromSupplier(connectionService::getStatus);
    }
}
