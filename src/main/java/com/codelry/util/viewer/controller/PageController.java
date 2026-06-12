package com.codelry.util.viewer.controller;

import com.codelry.util.viewer.model.PageResponse;
import com.codelry.util.viewer.service.PageService;
import io.micrometer.core.annotation.Timed;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

@RestController
@RequestMapping("/api/get")
public class PageController {

    private final PageService pageService;

    public PageController(PageService pageService) {
        this.pageService = pageService;
    }

    @Timed(value = "api.get.page", description = "Fetch a sorted page from cache")
    @GetMapping(value = "/page", produces = MediaType.APPLICATION_JSON_VALUE)
    public Mono<PageResponse> getPage(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "25") int pageSize,
            @RequestParam String sortField,
            @RequestParam(defaultValue = "true") boolean ascending
    ) {
        return pageService.getPage(page, pageSize, sortField, ascending);
    }
}
