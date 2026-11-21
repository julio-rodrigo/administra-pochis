package com.administrapochi.exceptions;

public class InvalidAuthenticationRequestException extends RuntimeException {
    public InvalidAuthenticationRequestException(String message) {
        super(message);
    }
}
