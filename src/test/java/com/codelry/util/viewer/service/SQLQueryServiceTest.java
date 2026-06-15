package com.codelry.util.viewer.service;

import com.codelry.util.viewer.config.CollectionLocation;
import org.junit.jupiter.api.Test;

import java.util.LinkedHashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class SQLQueryServiceTest {

    @Test
    void selectIdsStatementMatchesTypedAndStringFilterValues() {
        CollectionLocation location = new CollectionLocation("data", "inventory", "hotel");

        String statement = SQLQueryService.buildSelectIdsStatement(
                location,
                Map.of("rating", "5")
        );

        assertThat(statement)
                .isEqualTo("SELECT RAW META().id FROM `data`.`inventory`.`hotel`"
                        + " WHERE (`rating` = $filter_1 OR `rating` = $filter_string_1)");
    }

    @Test
    void filterParametersIncludeTypedAndTrimmedStringValues() {
        Map<String, String> filters = new LinkedHashMap<>();
        filters.put("rating", " 5 ");
        filters.put("active", "true");

        Map<String, Object> params = SQLQueryService.filterParameters(filters);

        assertThat(params)
                .containsEntry("filter_1", 5)
                .containsEntry("filter_string_1", "5")
                .containsEntry("filter_2", true)
                .containsEntry("filter_string_2", "true");
    }
}
