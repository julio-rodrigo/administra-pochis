package com.administrapochi.services;

import com.administrapochi.configurations.AuthenticatedUserProvider;
import com.administrapochi.configurations.PersistentLoginRepository;
import com.administrapochi.models.dtos.users.UserCreateRequest;
import com.administrapochi.models.dtos.users.UserResponse;
import com.administrapochi.models.dtos.users.UserUpdateRequest;
import com.administrapochi.exceptions.UserNotFoundException;
import com.administrapochi.exceptions.UsernameAlreadyExistsException;
import com.administrapochi.models.mappers.UserMapper;
import com.administrapochi.models.entities.User;
import com.administrapochi.models.enums.UserRole;
import com.administrapochi.repositories.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class UserServiceImpl implements UserService {

    private final UserRepository userRepository;
    private final UserMapper userMapper;
    private final PasswordEncoder passwordEncoder;
    private final PersistentLoginRepository persistentLogins;
    private final AuthenticatedUserProvider authenticatedUserProvider;

    @Override
    public List<UserResponse> findAll() {
        return userMapper.toResponseList(userRepository.findAll());
    }

    @Override
    public UserResponse findById(Integer id) {
        return userMapper.toResponse(findUser(id));
    }

    @Override
    @Transactional
    public UserResponse create(UserCreateRequest request) {
        if (userRepository.existsByUsername(request.getUsername())) {
            throw new UsernameAlreadyExistsException(request.getUsername());
        }

        PasswordPolicy.validate(request.getPassword());
        User user = userMapper.toEntity(request);
        user.setRole(request.getRole() == null ? UserRole.OWNER : request.getRole());
        user.setPasswordHash(passwordEncoder.encode(request.getPassword()));

        return userMapper.toResponse(userRepository.save(user));
    }

    @Override
    @Transactional
    public UserResponse update(Integer id, UserUpdateRequest request) {
        User user = findUserForUpdate(id);

        if (request.getUsername() != null
                && !request.getUsername().equals(user.getUsername())
                && userRepository.existsByUsername(request.getUsername())) {
            throw new UsernameAlreadyExistsException(request.getUsername());
        }

        userMapper.updateEntity(request, user);
        return userMapper.toResponse(userRepository.save(user));
    }

    @Override
    @Transactional
    public void delete(Integer id) {
        User user = findUserForUpdate(id);
        user.setActive(false);
        userRepository.save(user);
        persistentLogins.removeUserTokens(user.getUsername());
    }

    @Override
    @Transactional
    public void resetPassword(Integer id, String newPassword) {
        if (id.equals(authenticatedUserProvider.getCurrentUserId())) {
            throw new AccessDeniedException("Use the change-password endpoint for your own password");
        }
        User user = findUserForUpdate(id);
        PasswordPolicy.validate(newPassword);
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        userRepository.save(user);
        persistentLogins.removeUserTokens(user.getUsername());
    }

    private User findUser(Integer id) {
        return userRepository.findById(id)
                .orElseThrow(() -> new UserNotFoundException(id));
    }

    private User findUserForUpdate(Integer id) {
        return userRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new UserNotFoundException(id));
    }
}
