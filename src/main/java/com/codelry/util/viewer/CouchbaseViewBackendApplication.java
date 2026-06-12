package com.codelry.util.viewer;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan
public class CouchbaseViewBackendApplication {

    public static void main(String[] args) {
        SpringApplication.run(CouchbaseViewBackendApplication.class, args);
    }
}
