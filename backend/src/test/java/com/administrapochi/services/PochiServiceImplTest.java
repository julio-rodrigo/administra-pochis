package com.administrapochi.services;

import com.administrapochi.configurations.AuthenticatedUserProvider;
import com.administrapochi.models.dtos.pochis.CreatePochiRequest;
import com.administrapochi.models.dtos.pochis.PochiResponse;
import com.administrapochi.models.dtos.pochis.UpdatePochiRequest;
import com.administrapochi.exceptions.DuplicateEconomicNumberException;
import com.administrapochi.exceptions.DuplicateLicensePlateException;
import com.administrapochi.exceptions.PochiNotFoundException;
import com.administrapochi.exceptions.UserNotFoundException;
import com.administrapochi.models.mappers.PochiMapper;
import com.administrapochi.models.entities.Pochi;
import com.administrapochi.models.entities.User;
import com.administrapochi.models.enums.UserRole;
import com.administrapochi.repositories.PochiRepository;
import com.administrapochi.repositories.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PochiServiceImplTest {

    @Mock
    private PochiRepository pochiRepository;

    @Mock
    private PochiMapper pochiMapper;

    @Mock
    private UserRepository userRepository;

    @Mock
    private AuthenticatedUserProvider authenticatedUserProvider;

    @InjectMocks
    private PochiServiceImpl pochiService;

    @BeforeEach
    void setUp() {
        lenient().when(authenticatedUserProvider.getCurrentUser())
                .thenReturn(User.builder().id(17).role(UserRole.ADMIN).build());
    }

    @Test
    void findAllMapsPochisAndSupportsAnEmptyList() {
        List<PochiResponse> responses = List.of();
        when(pochiRepository.findAll()).thenReturn(List.of());
        when(pochiMapper.toResponseList(List.of())).thenReturn(responses);

        assertSame(responses, pochiService.findAll());
        verify(pochiRepository).findAll();
        verify(pochiMapper).toResponseList(List.of());
    }

    @Test
    void findByIdReturnsMappedPochi() {
        Pochi pochi = existingPochi();
        PochiResponse response = responseFor(pochi);
        when(pochiRepository.findById(1)).thenReturn(Optional.of(pochi));
        when(pochiMapper.toResponse(pochi)).thenReturn(response);

        assertSame(response, pochiService.findById(1));
        verify(pochiRepository).findById(1);
        verify(pochiMapper).toResponse(pochi);
    }

    @Test
    void findByIdThrowsWhenPochiDoesNotExist() {
        when(pochiRepository.findById(1)).thenReturn(Optional.empty());

        PochiNotFoundException exception = assertThrows(
                PochiNotFoundException.class, () -> pochiService.findById(1));

        assertEquals("Pochi not found with id: 1", exception.getMessage());
        verifyNoMoreInteractions(pochiMapper);
    }

    @Test
    void ownerQueriesOnlyCurrentlyOwnedPochis() {
        when(authenticatedUserProvider.getCurrentUser())
                .thenReturn(User.builder().id(37).role(UserRole.OWNER).build());
        Pochi owned = Pochi.builder().id(10).build();
        PochiResponse response = PochiResponse.builder().id(10).build();
        when(pochiRepository.findAllByOwner_IdOrderByIdAsc(37)).thenReturn(List.of(owned));
        when(pochiMapper.toResponseList(List.of(owned))).thenReturn(List.of(response));
        when(pochiRepository.findByIdAndOwner_Id(10, 37)).thenReturn(Optional.of(owned));
        when(pochiMapper.toResponse(owned)).thenReturn(response);
        when(pochiRepository.findByIdAndOwner_Id(11, 37)).thenReturn(Optional.empty());

        assertEquals(List.of(response), pochiService.findAll());
        assertSame(response, pochiService.findById(10));
        assertThrows(PochiNotFoundException.class, () -> pochiService.findById(11));
        verify(pochiRepository, never()).findAll();
        verify(pochiRepository, never()).findById(any());
    }

    @Test
    void createNormalizesValuesDefaultsUnionAndStartsActive() {
        CreatePochiRequest request = createRequest(" p-01 ", " mx-01 ", " local ");
        Pochi pochi = new Pochi();
        PochiResponse response = responseFor(pochi);
        when(pochiRepository.existsByEconomicNumber("P-01")).thenReturn(false);
        when(pochiRepository.existsByLicensePlate("MX-01")).thenReturn(false);
        when(userRepository.findById(2)).thenReturn(Optional.of(owner()));
        when(pochiMapper.toEntity(request)).thenReturn(pochi);
        when(pochiRepository.save(pochi)).thenReturn(pochi);
        when(pochiMapper.toResponse(pochi)).thenReturn(response);

        assertSame(response, pochiService.create(request));

        assertAll(
                () -> assertEquals("P-01", pochi.getEconomicNumber()),
                () -> assertEquals("MX-01", pochi.getLicensePlate()),
                () -> assertEquals("LOCAL", pochi.getUnionName()),
                () -> assertTrue(pochi.getActive()),
                () -> assertEquals(2, pochi.getOwner().getId()));
        verify(pochiRepository).save(pochi);
    }

    @Test
    void createUsesDefaultUnionForNullOrBlankAndDoesNotCheckMissingPlate() {
        CreatePochiRequest request = createRequest("01", "  ", " \t");
        Pochi pochi = new Pochi();
        when(pochiRepository.existsByEconomicNumber("01")).thenReturn(false);
        when(userRepository.findById(2)).thenReturn(Optional.of(owner()));
        when(pochiMapper.toEntity(request)).thenReturn(pochi);
        when(pochiRepository.save(pochi)).thenReturn(pochi);
        when(pochiMapper.toResponse(pochi)).thenReturn(responseFor(pochi));

        pochiService.create(request);

        assertAll(
                () -> assertEquals("UNTRAC", pochi.getUnionName()),
                () -> assertNull(pochi.getLicensePlate()),
                () -> assertTrue(pochi.getActive()));
        verify(pochiRepository, never()).existsByLicensePlate(any());
    }

    @Test
    void createThrowsForDuplicateEconomicNumberBeforeMapping() {
        CreatePochiRequest request = createRequest(" p-01 ", null, null);
        when(pochiRepository.existsByEconomicNumber("P-01")).thenReturn(true);

        DuplicateEconomicNumberException exception = assertThrows(
                DuplicateEconomicNumberException.class, () -> pochiService.create(request));

        assertEquals("A pochi with economic number 'P-01' already exists", exception.getMessage());
        verify(pochiRepository, never()).save(any(Pochi.class));
        verifyNoMoreInteractions(pochiMapper);
    }

    @Test
    void createThrowsForDuplicateLicensePlate() {
        CreatePochiRequest request = createRequest("01", " ab-1 ", null);
        when(pochiRepository.existsByEconomicNumber("01")).thenReturn(false);
        when(pochiRepository.existsByLicensePlate("AB-1")).thenReturn(true);

        DuplicateLicensePlateException exception = assertThrows(
                DuplicateLicensePlateException.class, () -> pochiService.create(request));

        assertEquals("A pochi with license plate 'AB-1' already exists", exception.getMessage());
        verify(pochiRepository, never()).save(any(Pochi.class));
        verifyNoMoreInteractions(pochiMapper);
    }

    @ParameterizedTest
    @EnumSource(UserRole.class)
    void createAcceptsOwnerAndAdminUsersAsOwners(UserRole role) {
        User owner = User.builder().id(2).role(role).active(true).build();
        CreatePochiRequest request = createRequest("P-01", null, null);
        Pochi pochi = new Pochi();
        when(userRepository.findById(2)).thenReturn(Optional.of(owner));
        when(pochiMapper.toEntity(request)).thenReturn(pochi);
        when(pochiRepository.save(pochi)).thenReturn(pochi);
        when(pochiMapper.toResponse(pochi)).thenAnswer(invocation -> responseFor(pochi));

        PochiResponse response = pochiService.create(request);

        assertSame(owner, pochi.getOwner());
        assertEquals(2, response.getOwnerId());
        verify(userRepository).findById(2);
    }

    @Test
    void createRejectsNonexistentOwnerWithoutPersisting() {
        CreatePochiRequest request = createRequest("P-01", null, null);
        when(userRepository.findById(2)).thenReturn(Optional.empty());

        assertThrows(UserNotFoundException.class, () -> pochiService.create(request));

        verify(pochiRepository, never()).save(any(Pochi.class));
        verifyNoMoreInteractions(pochiMapper);
    }

    @Test
    void updateNormalizesAndPreservesSystemControlledValues() {
        Pochi pochi = existingPochi();
        pochi.setActive(false);
        UpdatePochiRequest request = updateRequest(" new-01 ", " plate-2 ");
        PochiResponse response = responseFor(pochi);
        when(pochiRepository.findByIdForUpdate(1)).thenReturn(Optional.of(pochi));
        when(pochiRepository.existsByEconomicNumberAndIdNot("NEW-01", 1)).thenReturn(false);
        when(pochiRepository.existsByLicensePlateAndIdNot("PLATE-2", 1)).thenReturn(false);
        when(userRepository.findById(2)).thenReturn(Optional.of(owner()));
        when(pochiRepository.save(pochi)).thenReturn(pochi);
        when(pochiMapper.toResponse(pochi)).thenReturn(response);

        assertSame(response, pochiService.update(1, request));

        assertAll(
                () -> assertEquals(1, pochi.getId()),
                () -> assertEquals("NEW-01", pochi.getEconomicNumber()),
                () -> assertEquals("PLATE-2", pochi.getLicensePlate()),
                () -> assertEquals("UNTRAC", pochi.getUnionName()),
                () -> assertFalse(pochi.getActive()),
                () -> assertEquals(Instant.parse("2026-01-01T00:00:00Z"), pochi.getCreatedAt()));
        verify(pochiMapper).updateEntity(request, pochi);
        verify(pochiRepository).save(pochi);
    }

    @Test
    void updateAllowsExistingUniqueValuesAndClearsBlankLicensePlate() {
        Pochi pochi = existingPochi();
        UpdatePochiRequest request = updateRequest("p-01", " ");
        when(pochiRepository.findByIdForUpdate(1)).thenReturn(Optional.of(pochi));
        when(pochiRepository.existsByEconomicNumberAndIdNot("P-01", 1)).thenReturn(false);
        when(userRepository.findById(2)).thenReturn(Optional.of(owner()));
        when(pochiRepository.save(pochi)).thenReturn(pochi);
        when(pochiMapper.toResponse(pochi)).thenReturn(responseFor(pochi));

        pochiService.update(1, request);

        assertEquals("P-01", pochi.getEconomicNumber());
        assertNull(pochi.getLicensePlate());
        verify(pochiRepository, never()).existsByLicensePlateAndIdNot(any(), any());
    }

    @Test
    void updateRejectsEconomicNumberUsedByAnotherPochi() {
        Pochi pochi = existingPochi();
        UpdatePochiRequest request = updateRequest("taken", "P-01");
        when(pochiRepository.findByIdForUpdate(1)).thenReturn(Optional.of(pochi));
        when(pochiRepository.existsByEconomicNumberAndIdNot("TAKEN", 1)).thenReturn(true);

        assertThrows(DuplicateEconomicNumberException.class, () -> pochiService.update(1, request));

        verify(pochiRepository, never()).save(any(Pochi.class));
        verify(pochiMapper, never()).updateEntity(any(), any());
    }

    @Test
    void updateRejectsLicensePlateUsedByAnotherPochi() {
        Pochi pochi = existingPochi();
        UpdatePochiRequest request = updateRequest("P-01", "taken");
        when(pochiRepository.findByIdForUpdate(1)).thenReturn(Optional.of(pochi));
        when(pochiRepository.existsByEconomicNumberAndIdNot("P-01", 1)).thenReturn(false);
        when(pochiRepository.existsByLicensePlateAndIdNot("TAKEN", 1)).thenReturn(true);

        assertThrows(DuplicateLicensePlateException.class, () -> pochiService.update(1, request));

        verify(pochiRepository, never()).save(any(Pochi.class));
        verify(pochiMapper, never()).updateEntity(any(), any());
    }

    @Test
    void updateThrowsWhenPochiDoesNotExist() {
        when(pochiRepository.findByIdForUpdate(1)).thenReturn(Optional.empty());

        assertThrows(PochiNotFoundException.class,
                () -> pochiService.update(1, updateRequest("P-01", null)));

        verifyNoMoreInteractions(pochiMapper);
    }

    @Test
    void updateResolvesAndReplacesOwner() {
        Pochi pochi = existingPochi();
        User newOwner = User.builder().id(3).role(UserRole.ADMIN).build();
        UpdatePochiRequest request = updateRequest("P-01", "MX-01");
        request.setOwnerId(3);
        when(pochiRepository.findByIdForUpdate(1)).thenReturn(Optional.of(pochi));
        when(userRepository.findById(3)).thenReturn(Optional.of(newOwner));
        when(pochiRepository.save(pochi)).thenReturn(pochi);
        when(pochiMapper.toResponse(pochi)).thenAnswer(invocation -> responseFor(pochi));

        PochiResponse response = pochiService.update(1, request);

        assertSame(newOwner, pochi.getOwner());
        assertEquals(3, response.getOwnerId());
        verify(pochiMapper).updateEntity(request, pochi);
    }

    @Test
    void updateRejectsNonexistentOwnerAndPreservesCurrentOwner() {
        Pochi pochi = existingPochi();
        User originalOwner = pochi.getOwner();
        UpdatePochiRequest request = updateRequest("P-01", null);
        request.setOwnerId(99);
        when(pochiRepository.findByIdForUpdate(1)).thenReturn(Optional.of(pochi));
        when(userRepository.findById(99)).thenReturn(Optional.empty());

        assertThrows(UserNotFoundException.class, () -> pochiService.update(1, request));

        assertSame(originalOwner, pochi.getOwner());
        verify(pochiRepository, never()).save(any(Pochi.class));
        verify(pochiMapper, never()).updateEntity(any(), any());
    }

    @Test
    void activateChangesInactivePochiAndReturnsMappedResponse() {
        Pochi pochi = existingPochi();
        pochi.setActive(false);
        PochiResponse response = responseFor(pochi);
        when(pochiRepository.findById(1)).thenReturn(Optional.of(pochi));
        when(pochiRepository.save(pochi)).thenReturn(pochi);
        when(pochiMapper.toResponse(pochi)).thenReturn(response);

        assertSame(response, pochiService.activate(1));
        assertTrue(pochi.getActive());
        verify(pochiRepository).save(pochi);
    }

    @Test
    void activateIsIdempotentWhenAlreadyActive() {
        Pochi pochi = existingPochi();
        when(pochiRepository.findById(1)).thenReturn(Optional.of(pochi));
        when(pochiMapper.toResponse(pochi)).thenReturn(responseFor(pochi));

        pochiService.activate(1);

        verify(pochiRepository, never()).save(any(Pochi.class));
    }

    @Test
    void deactivateChangesActivePochiAndReturnsMappedResponse() {
        Pochi pochi = existingPochi();
        PochiResponse response = responseFor(pochi);
        when(pochiRepository.findById(1)).thenReturn(Optional.of(pochi));
        when(pochiRepository.save(pochi)).thenReturn(pochi);
        when(pochiMapper.toResponse(pochi)).thenReturn(response);

        assertSame(response, pochiService.deactivate(1));
        assertFalse(pochi.getActive());
        verify(pochiRepository).save(pochi);
    }

    @Test
    void deactivateIsIdempotentWhenAlreadyInactive() {
        Pochi pochi = existingPochi();
        pochi.setActive(false);
        when(pochiRepository.findById(1)).thenReturn(Optional.of(pochi));
        when(pochiMapper.toResponse(pochi)).thenReturn(responseFor(pochi));

        pochiService.deactivate(1);

        verify(pochiRepository, never()).save(any(Pochi.class));
    }

    @Test
    void activationAndDeactivationThrowWhenPochiDoesNotExist() {
        when(pochiRepository.findById(1)).thenReturn(Optional.empty());

        assertAll(
                () -> assertThrows(PochiNotFoundException.class, () -> pochiService.activate(1)),
                () -> assertThrows(PochiNotFoundException.class, () -> pochiService.deactivate(1)));
    }

    private Pochi existingPochi() {
        return Pochi.builder()
                .id(1)
                .economicNumber("P-01")
                .licensePlate("MX-01")
                .unionName("UNTRAC")
                .owner(owner())
                .active(true)
                .createdAt(Instant.parse("2026-01-01T00:00:00Z"))
                .updatedAt(Instant.parse("2026-01-01T00:00:00Z"))
                .build();
    }

    private PochiResponse responseFor(Pochi pochi) {
        return PochiResponse.builder()
                .id(pochi.getId())
                .economicNumber(pochi.getEconomicNumber())
                .licensePlate(pochi.getLicensePlate())
                .unionName(pochi.getUnionName())
                .ownerId(pochi.getOwner() == null ? null : pochi.getOwner().getId())
                .active(pochi.getActive())
                .createdAt(pochi.getCreatedAt())
                .updatedAt(pochi.getUpdatedAt())
                .build();
    }

    private CreatePochiRequest createRequest(String economicNumber, String licensePlate, String unionName) {
        CreatePochiRequest request = new CreatePochiRequest();
        request.setEconomicNumber(economicNumber);
        request.setLicensePlate(licensePlate);
        request.setUnionName(unionName);
        request.setOwnerId(2);
        return request;
    }

    private UpdatePochiRequest updateRequest(String economicNumber, String licensePlate) {
        UpdatePochiRequest request = new UpdatePochiRequest();
        request.setEconomicNumber(economicNumber);
        request.setLicensePlate(licensePlate);
        request.setOwnerId(2);
        return request;
    }

    private User owner() {
        return User.builder().id(2).name("Pochi owner").role(UserRole.OWNER).build();
    }
}
