package com.administrapochi.exceptions;

public class BootstrapUnavailableException extends RuntimeException {
    public BootstrapUnavailableException() {
        super("Initial registration is unavailable");
    }
}
