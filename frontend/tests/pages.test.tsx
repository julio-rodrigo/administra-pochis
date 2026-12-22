// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { AxiosError, AxiosHeaders } from 'axios'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import { routes } from '../src/app/router/router'
import { authKeys } from '../src/features/auth/utils/queryKeys'
import { createCharge, getCharge, getChargePreview, getCharges } from '../src/features/administration-charges/api'
import type { AdministrationChargePreview } from '../src/features/administration-charges/types'
import { createRule, deactivateRule, getApplicableRule, getRule, getRules, updateRule } from '../src/features/administration-fee-rules/api'
import { getSettlement } from '../src/features/settlements/api/settlements.api'
import type { SettlementResponse } from '../src/features/settlements/types/settlement.types'

const state = vi.hoisted(() => ({ role: 'ADMIN' as 'ADMIN' | 'OWNER' }))
vi.mock('../src/features/auth/hooks/useCurrentUser', () => ({
  useCurrentUser: () => ({ data: { id: 1, name: 'Usuario', username: 'usuario', role: state.role }, isPending: false }),
}))
vi.mock('../src/features/pochis/hooks/usePochis', () => ({
  usePochis: () => ({ data: [{ id: 5, economicNumber: 'P-5', active: true }, { id: 6, economicNumber: 'P-6', active: true }], isPending: false, isError: false }),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))
vi.mock('../src/features/administration-charges/api', () => ({ getCharges: vi.fn(), getCharge: vi.fn(), getChargePreview: vi.fn(), createCharge: vi.fn() }))
vi.mock('../src/features/administration-fee-rules/api', () => ({ getRules: vi.fn(), getRule: vi.fn(), getApplicableRule: vi.fn(), createRule: vi.fn(), updateRule: vi.fn(), deactivateRule: vi.fn() }))
vi.mock('../src/features/settlements/api/settlements.api', async (importOriginal) => ({
  ...await importOriginal<typeof import('../src/features/settlements/api/settlements.api')>(),
  getSettlement: vi.fn(),
}))

const rule = { id: 8, pochiId: 5, pochiIdentifier: 'P-5', oneShiftAmount: 10, twoShiftsAmount: 20, validFrom: '2026-01-01', validTo: null, active: false, global: false, createdAt: '', updatedAt: '' }
const charge = { id: 24, pochiId: 5, pochiIdentifier: 'P-5', chargeDate: '2026-01-01', administrationFeeRuleId: 8, globalRule: true, shiftCount: 1, suggestedAmount: 10, amount: 12, adjusted: true, note: 'Motivo', createdById: 1, createdByName: 'Usuario', createdAt: '2026-01-01T10:00:00', settlements: [{ settlementId: 33, pochiAssignmentIds: [17], shifts: 'MORNING', expectedAmount: 50, acceptedAmount: 50, settledAt: '2026-01-01T09:00:00' }] }
const assignment = { id: 17, assignmentDate: '2026-01-01', shift: 'MORNING', pochiId: 5, pochiIdentifier: 'P-5', driverId: 7, driverName: 'Conductor', notes: null, createdAt: '', updatedAt: '', createdById: 1, createdByName: 'Usuario', updatedById: null, updatedByName: null }
const settlement: SettlementResponse = { id: 33, driverId: 7, driverName: 'Conductor', pochiId: 5, pochiIdentifier: 'P-5', workDate: '2026-01-01', expectedAmount: 50, acceptedAmount: 50, adjustmentReason: null, notes: null, pochiAssignments: [assignment], createdById: 1, createdByName: 'Usuario', modifiedById: null, modifiedByName: null, createdAt: '', updatedAt: '' }
const emptyPage = { content: [], number: 0, size: 20, totalElements: 0, totalPages: 0, numberOfElements: 0, first: true, last: true, empty: true, pageable: { pageNumber: 0, pageSize: 20, offset: 0, paged: true, unpaged: false, sort: { empty: true, sorted: false, unsorted: true } }, sort: { empty: true, sorted: false, unsorted: true } }

function open(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  client.setQueryData(authKeys.currentUser(), { id: 1, role: state.role })
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>)
  return router
}

beforeEach(() => {
  state.role = 'ADMIN'
  vi.mocked(getCharges).mockResolvedValue(emptyPage)
  vi.mocked(getRules).mockResolvedValue([])
  vi.mocked(getRule).mockResolvedValue(rule)
  vi.mocked(getCharge).mockResolvedValue(charge)
  vi.mocked(getSettlement).mockResolvedValue(settlement)
  vi.mocked(getChargePreview).mockImplementation(async (pochiId, chargeDate) => ({
    pochiId, chargeDate, shiftCount: 1, ruleId: 8, suggestedAmount: 10, available: true, reason: null,
  }))
  vi.mocked(getApplicableRule).mockResolvedValue(rule)
})
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.restoreAllMocks() })

describe('rutas y formularios administrativos', () => {
  it('OWNER consulta cobros sin acción de alta y no accede a reglas ni al alta', async () => {
    state.role = 'OWNER'
    const router = open('/app/charges')
    expect(await screen.findByText('No hay cobros para los filtros seleccionados.')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Nuevo cobro' })).toBeNull()
    await router.navigate('/app/charges/new')
    expect(await screen.findByRole('heading', { name: 'Acceso denegado' })).toBeTruthy()
    await router.navigate('/app/rules/administrative')
    expect(await screen.findByRole('heading', { name: 'Acceso denegado' })).toBeTruthy()
    expect(getRules).not.toHaveBeenCalled()
  })

  it('crea el cobro solo tras confirmar y navega al detalle', async () => {
    vi.mocked(createCharge).mockResolvedValue(charge)
    const router = open('/app/charges/new')
    fireEvent.change(screen.getByLabelText('Pochi'), { target: { value: '5' } })
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '2026-01-01' } })
    fireEvent.change(screen.getByLabelText('Importe opcional'), { target: { value: '12' } })
    fireEvent.change(screen.getByLabelText('Nota opcional'), { target: { value: 'Motivo' } })
    await screen.findByText('Disponibilidad: Disponible')
    fireEvent.click(screen.getByRole('button', { name: 'Crear cobro' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('P-5')).toBeTruthy()
    expect(within(dialog).getByText('$12.00')).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    expect(createCharge).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Crear cobro' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar creación' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/app/charges/24'))
    expect(toast.success).toHaveBeenCalledWith('Cobro administrativo registrado.')
    expect(vi.mocked(createCharge).mock.calls[0][0]).toEqual({ pochiId: 5, chargeDate: '2026-01-01', amount: 12, note: 'Motivo' })
  })

  it('consulta solo con selección válida y actualiza turnos al cambiar Pochi o fecha', async () => {
    vi.mocked(getChargePreview).mockImplementation(async (pochiId, chargeDate) => ({
      pochiId, chargeDate, shiftCount: pochiId === 6 ? 2 : 1, ruleId: 8, suggestedAmount: pochiId === 6 ? 20 : 10, available: true, reason: null,
    }))
    open('/app/charges/new')
    fireEvent.change(screen.getByLabelText('Pochi'), { target: { value: '5' } })
    expect(getChargePreview).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '2026-01-01' } })
    expect(await screen.findByText('Turnos: 1')).toBeTruthy()
    expect(screen.getByText('Importe sugerido: $10.00')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Pochi'), { target: { value: '6' } })
    expect(await screen.findByText('Turnos: 2')).toBeTruthy()
    expect(screen.getByText('Importe sugerido: $20.00')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '2026-01-02' } })
    await waitFor(() => expect(getChargePreview).toHaveBeenCalledWith(6, '2026-01-02', expect.any(AbortSignal)))
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '' } })
    expect(screen.queryByText('Importe sugerido: $20.00')).toBeNull()
    expect(screen.getByRole('button', { name: 'Crear cobro' })).toHaveProperty('disabled', true)
  })

  it('muestra la regla global sin alterar el importe sugerido', async () => {
    vi.mocked(getRule).mockResolvedValue({ ...rule, global: true, pochiId: null, pochiIdentifier: null })
    open('/app/charges/new?pochiId=5&chargeDate=2026-01-01')
    expect(await screen.findByText('Regla aplicada: #8 (Global)')).toBeTruthy()
    expect(screen.getByText('Importe sugerido: $10.00')).toBeTruthy()
    expect(getRule).toHaveBeenCalledWith(8)
  })

  it('identifica una regla específica con el identificador visible del Pochi', async () => {
    vi.mocked(getRule).mockResolvedValue({ ...rule, pochiIdentifier: 'P-82' })
    open('/app/charges/new?pochiId=5&chargeDate=2026-01-01')
    expect(await screen.findByText('Regla aplicada: #8 (Específica del Pochi P-82)')).toBeTruthy()
    expect(screen.getByText('Importe sugerido: $10.00')).toBeTruthy()
  })

  it('no muestra un ámbito anterior al cambiar la fecha o el Pochi', async () => {
    let resolveOld!: (value: typeof rule) => void
    vi.mocked(getChargePreview).mockImplementation(async (pochiId, chargeDate) => ({
      pochiId, chargeDate, shiftCount: 1, ruleId: pochiId === 6 ? 10 : chargeDate === '2026-01-02' ? 9 : 8,
      suggestedAmount: 10, available: true, reason: null,
    }))
    vi.mocked(getRule).mockImplementation((id) => {
      if (id === 8) return new Promise((resolve) => { resolveOld = resolve })
      if (id === 9) return Promise.resolve({ ...rule, id, global: true, pochiId: null, pochiIdentifier: null })
      return Promise.resolve({ ...rule, id, pochiId: 6, pochiIdentifier: 'P-6' })
    })
    open('/app/charges/new?pochiId=5&chargeDate=2026-01-01')
    expect(await screen.findByText('Consultando ámbito de la regla...')).toBeTruthy()
    expect(screen.getByText('Regla aplicada: #8')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '2026-01-02' } })
    expect(await screen.findByText('Regla aplicada: #9 (Global)')).toBeTruthy()
    await act(async () => resolveOld(rule))
    expect(screen.queryByText(/Regla aplicada: #8/)).toBeNull()
    expect(screen.getByText('Regla aplicada: #9 (Global)')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Pochi'), { target: { value: '6' } })
    expect(await screen.findByText('Regla aplicada: #10 (Específica del Pochi P-6)')).toBeTruthy()
    expect(screen.queryByText(/Regla aplicada: #9/)).toBeNull()
    expect(screen.getByText('Importe sugerido: $10.00')).toBeTruthy()
  })

  it('conserva la regla y permite crear si falla la consulta de su ámbito', async () => {
    vi.mocked(getRule).mockRejectedValue(new Error('fallo de red'))
    open('/app/charges/new?pochiId=5&chargeDate=2026-01-01')
    expect(await screen.findByText('No fue posible obtener el ámbito de la regla.')).toBeTruthy()
    expect(screen.getByText('Regla aplicada: #8')).toBeTruthy()
    expect(screen.getByText('Importe sugerido: $10.00')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Crear cobro' })).toHaveProperty('disabled', false)
  })

  it('solo consulta el ámbito si la vista previa identifica una regla', async () => {
    vi.mocked(getChargePreview).mockResolvedValue({ pochiId: 5, chargeDate: '2026-01-01', shiftCount: null, ruleId: null, suggestedAmount: null, available: false, reason: 'RULE_NOT_FOUND' })
    open('/app/charges/new?pochiId=5&chargeDate=2026-01-01')
    expect(await screen.findByText('No existe una regla administrativa aplicable.')).toBeTruthy()
    expect(getRule).not.toHaveBeenCalled()
    expect(screen.queryByText(/Regla aplicada:/)).toBeNull()
  })

  it('muestra el ámbito cuando una vista previa no disponible identifica la regla', async () => {
    vi.mocked(getChargePreview).mockResolvedValue({ pochiId: 5, chargeDate: '2026-01-01', shiftCount: 1, ruleId: 8, suggestedAmount: 0, available: false, reason: 'NON_POSITIVE_SUGGESTED_AMOUNT' })
    open('/app/charges/new?pochiId=5&chargeDate=2026-01-01')
    expect(await screen.findByText('Regla aplicada: #8 (Específica del Pochi P-5)')).toBeTruthy()
    expect(screen.getByText('Disponibilidad: No disponible')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Crear cobro' })).toHaveProperty('disabled', true)
  })

  it('ignora respuestas antiguas cuando cambia la selección', async () => {
    let resolveOld!: (value: AdministrationChargePreview) => void
    let resolveNew!: (value: AdministrationChargePreview) => void
    vi.mocked(getChargePreview).mockImplementation((id) => new Promise((resolve) => {
      if (id === 5) resolveOld = resolve
      else resolveNew = resolve
    }))
    open('/app/charges/new')
    fireEvent.change(screen.getByLabelText('Pochi'), { target: { value: '5' } })
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '2026-01-01' } })
    await waitFor(() => expect(getChargePreview).toHaveBeenCalledTimes(1))
    expect(screen.getByRole('status').textContent).toContain('Consultando')
    fireEvent.change(screen.getByLabelText('Pochi'), { target: { value: '6' } })
    await waitFor(() => expect(getChargePreview).toHaveBeenCalledTimes(2))
    await act(async () => resolveNew({ pochiId: 6, chargeDate: '2026-01-01', shiftCount: 2, ruleId: 9, suggestedAmount: 20, available: true, reason: null }))
    expect(await screen.findByText('Importe sugerido: $20.00')).toBeTruthy()
    await act(async () => resolveOld({ pochiId: 5, chargeDate: '2026-01-01', shiftCount: 1, ruleId: 8, suggestedAmount: 10, available: true, reason: null }))
    expect(screen.getByText('Importe sugerido: $20.00')).toBeTruthy()
    expect(screen.queryByText('Importe sugerido: $10.00')).toBeNull()
  })

  it.each([
    ['CHARGE_ALREADY_EXISTS', 'Ya existe un cobro administrativo'],
    ['SETTLEMENT_MISSING', 'Falta una liquidación'],
  ] as const)('explica %s y bloquea la creación', async (reason, message) => {
    vi.mocked(getChargePreview).mockResolvedValue({ pochiId: 5, chargeDate: '2026-01-01', shiftCount: null, ruleId: null, suggestedAmount: null, available: false, reason })
    open('/app/charges/new?pochiId=5&chargeDate=2026-01-01')
    expect(await screen.findByText(new RegExp(message))).toBeTruthy()
    expect(screen.getByText('Disponibilidad: No disponible')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Crear cobro' })).toHaveProperty('disabled', true)
    expect(screen.getByLabelText('Pochi')).not.toHaveProperty('disabled', true)
  })

  it('muestra errores operativos de la vista previa y permite reintentar', async () => {
    vi.mocked(getChargePreview).mockRejectedValueOnce(new Error('fallo de red'))
      .mockResolvedValueOnce({ pochiId: 5, chargeDate: '2026-01-01', shiftCount: 1, ruleId: 8, suggestedAmount: 10, available: true, reason: null })
    open('/app/charges/new?pochiId=5&chargeDate=2026-01-01')
    expect(await screen.findByText('No fue posible completar la operación. Intenta nuevamente.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Crear cobro' })).toHaveProperty('disabled', true)
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Disponibilidad: Disponible')).toBeTruthy()
  })

  it('rechaza una respuesta de vista previa que no corresponde a la selección', async () => {
    vi.mocked(getChargePreview).mockResolvedValue({ pochiId: 6, chargeDate: '2026-01-01', shiftCount: 1, ruleId: 8, suggestedAmount: 10, available: true, reason: null })
    open('/app/charges/new?pochiId=5&chargeDate=2026-01-01')
    expect(await screen.findByText('La vista previa no corresponde a la selección actual.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Crear cobro' })).toHaveProperty('disabled', true)
  })

  it('compara importes numéricamente sin exigir nota para el mismo valor', async () => {
    open('/app/charges/new?pochiId=5&chargeDate=2026-01-01')
    await screen.findByText('Disponibilidad: Disponible')
    fireEvent.change(screen.getByLabelText('Importe opcional'), { target: { value: '10.0' } })
    fireEvent.click(screen.getByRole('button', { name: 'Crear cobro' }))
    expect(await screen.findByRole('dialog')).toBeTruthy()
    expect(screen.queryByText(/Agrega una nota/)).toBeNull()
  })

  it('evita doble envío y permite aceptar el importe sugerido', async () => {
    let finish!: (value: typeof charge) => void
    vi.mocked(createCharge).mockImplementation(() => new Promise((resolve) => { finish = resolve }))
    const router = open('/app/charges/new?pochiId=5&chargeDate=2026-01-01')
    await screen.findByText('Disponibilidad: Disponible')
    fireEvent.click(screen.getByRole('button', { name: 'Crear cobro' }))
    const confirm = await screen.findByRole('button', { name: 'Confirmar creación' })
    fireEvent.click(confirm)
    fireEvent.click(confirm)
    await waitFor(() => expect(createCharge).toHaveBeenCalledTimes(1))
    expect(vi.mocked(createCharge).mock.calls[0][0]).toEqual({ pochiId: 5, chargeDate: '2026-01-01' })
    await act(async () => finish(charge))
    await waitFor(() => expect(router.state.location.pathname).toBe('/app/charges/24'))
    expect(toast.warning).toHaveBeenCalledWith('El importe registrado es $12.00; el backend recalculó el cobro.')
  })

  it('notifica y muestra un conflicto del POST posterior a una vista previa válida', async () => {
    vi.mocked(createCharge).mockRejectedValue(new AxiosError('error', undefined, undefined, undefined, { data: { detail: 'An Administration Charge already exists for Pochi 5.' }, status: 409, statusText: '', headers: {}, config: { headers: new AxiosHeaders() } }))
    open('/app/charges/new?pochiId=5&chargeDate=2026-01-01')
    await screen.findByText('Disponibilidad: Disponible')
    fireEvent.click(screen.getByRole('button', { name: 'Crear cobro' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar creación' }))
    expect(await screen.findByText(/Ya existe un cobro diario/)).toBeTruthy()
    expect(toast.error).toHaveBeenCalled()
  })

  it('navega desde Settlement con Pochi y fecha y ejecuta la vista previa', async () => {
    vi.mocked(getSettlement).mockResolvedValue({ ...settlement, pochiAssignments: [assignment, { ...assignment, id: 18, shift: 'AFTERNOON' }] })
    const router = open('/app/settlements/33')
    const link = await screen.findByRole('link', { name: 'Crear cobro administrativo' })
    expect(link.getAttribute('href')).toBe('/app/charges/new?pochiId=5&chargeDate=2026-01-01')
    fireEvent.click(link)
    await waitFor(() => expect(router.state.location.pathname).toBe('/app/charges/new'))
    expect(screen.getByLabelText('Pochi')).toHaveProperty('value', '5')
    expect(screen.getByLabelText('Fecha')).toHaveProperty('value', '2026-01-01')
    await waitFor(() => expect(getChargePreview).toHaveBeenCalledWith(5, '2026-01-01', expect.any(AbortSignal)))
    expect(await screen.findByText('Disponibilidad: Disponible')).toBeTruthy()
  })

  it.each([
    { ...assignment, id: 18, pochiId: 6 },
    { ...assignment, id: 18, assignmentDate: '2026-01-02' },
  ])('exige selección manual cuando Settlement tiene asociaciones ambiguas', async (other) => {
    vi.mocked(getSettlement).mockResolvedValue({ ...settlement, pochiAssignments: [assignment, other] })
    const router = open('/app/settlements/33')
    const link = await screen.findByRole('link', { name: 'Crear cobro administrativo' })
    expect(link.getAttribute('href')).toBe('/app/charges/new')
    fireEvent.click(link)
    await waitFor(() => expect(router.state.location.pathname).toBe('/app/charges/new'))
    expect(screen.getByLabelText('Pochi')).toHaveProperty('value', '')
    expect(screen.getByLabelText('Fecha')).toHaveProperty('value', '')
    expect(getChargePreview).not.toHaveBeenCalled()
  })

  it('no muestra la acción de crear cobro a OWNER en el detalle de Settlement', async () => {
    state.role = 'OWNER'
    open('/app/settlements/33')
    expect(await screen.findByRole('heading', { name: 'Detalle de liquidación' })).toBeTruthy()
    await screen.findByText('P-5')
    expect(screen.queryByRole('link', { name: 'Crear cobro administrativo' })).toBeNull()
  })

  it('aplica filtros y usa paginación del servidor', async () => {
    vi.mocked(getCharges).mockResolvedValue({ ...emptyPage, content: [charge], totalElements: 21, totalPages: 2, empty: false })
    open('/app/charges')
    await screen.findAllByText('P-5', { selector: 'option' })
    fireEvent.change(screen.getByLabelText('Pochi'), { target: { value: '5' } })
    fireEvent.change(screen.getByLabelText('Ajustado'), { target: { value: 'true' } })
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar filtros' }))
    await waitFor(() => expect(getCharges).toHaveBeenCalledWith(expect.objectContaining({ pochiId: 5, adjusted: true, page: 0 })))
    fireEvent.click(await screen.findByRole('button', { name: 'Siguiente' }))
    await waitFor(() => expect(getCharges).toHaveBeenCalledWith(expect.objectContaining({ pochiId: 5, adjusted: true, page: 1 })))
  })

  it('OWNER ve el detalle y las liquidaciones vinculadas sin acciones de edición', async () => {
    state.role = 'OWNER'
    open('/app/charges/24')
    expect(await screen.findByText('Liquidación #33')).toBeTruthy()
    expect(screen.getByText('Motivo')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /editar|cancelar/i })).toBeNull()
  })

  it('consulta la regla aplicable sin presentar un cálculo de cobro', async () => {
    open('/app/rules/administrative')
    const options = await screen.findAllByLabelText('Pochi')
    fireEvent.change(options[1], { target: { value: '5' } })
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '2026-01-01' } })
    fireEvent.click(screen.getByRole('button', { name: 'Consultar' }))
    expect(await screen.findByText('Regla #8')).toBeTruthy()
    expect(getApplicableRule).toHaveBeenCalledWith(5, '2026-01-01')
    expect(screen.getByText(/no calcula el cobro definitivo/)).toBeTruthy()
  })

  it('abre el detalle correcto al pulsar una celda de la fila', async () => {
    vi.mocked(getRules).mockResolvedValue([rule, { ...rule, id: 9 }])
    const router = open('/app/rules/administrative')
    const row = await screen.findByRole('row', { name: /Regla #9\./ })
    expect(row.className).toContain('cursor-pointer')
    expect(row.className).toContain('focus-visible:')
    fireEvent.click(within(row).getByText('Inactiva'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/app/rules/administrative/9'))
  })

  it.each([
    ['row', 'Enter'], ['row', ' '], ['group', 'Enter'], ['group', ' '],
  ] as const)('abre la regla con teclado desde %s usando %s', async (role, key) => {
    vi.mocked(getRules).mockResolvedValue([rule])
    const router = open('/app/rules/administrative')
    const item = await screen.findByRole(role, { name: /Regla #8\./ })
    expect(item.getAttribute('tabindex')).toBe('0')
    fireEvent.keyDown(item, { key })
    await waitFor(() => expect(router.state.location.pathname).toBe('/app/rules/administrative/8'))
  })

  it('abre el detalle al pulsar la tarjeta móvil', async () => {
    vi.mocked(getRules).mockResolvedValue([rule])
    const router = open('/app/rules/administrative')
    const card = await screen.findByRole('group', { name: /Regla #8\./ })
    fireEvent.click(within(card).getByText(/Un turno:/))
    await waitFor(() => expect(router.state.location.pathname).toBe('/app/rules/administrative/8'))
  })

  it.each([
    ['row', '#8'], ['group', 'Regla #8'],
  ] as const)('permite usar el enlace de %s sin navegación duplicada', async (role, name) => {
    vi.mocked(getRules).mockResolvedValue([rule])
    const router = open('/app/rules/administrative')
    const item = await screen.findByRole(role, { name: /Regla #8\./ })
    const navigate = vi.spyOn(router, 'navigate')
    const link = within(item).getByRole('link', { name })
    fireEvent.keyDown(link, { key: 'Enter' })
    expect(navigate).not.toHaveBeenCalled()
    fireEvent.click(link)
    await waitFor(() => expect(router.state.location.pathname).toBe('/app/rules/administrative/8'))
    expect(navigate).toHaveBeenCalledTimes(1)
  })

  it('muestra la solicitud de nota si el importe difiere del sugerido', async () => {
    open('/app/charges/new')
    fireEvent.change(screen.getByLabelText('Pochi'), { target: { value: '5' } })
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '2026-01-01' } })
    fireEvent.change(screen.getByLabelText('Importe opcional'), { target: { value: '12' } })
    await screen.findByText('Disponibilidad: Disponible')
    fireEvent.click(screen.getByRole('button', { name: 'Crear cobro' }))
    expect(await screen.findByText(/Agrega una nota que justifique/)).toBeTruthy()
    expect(createCharge).not.toHaveBeenCalled()
  })

  it('crea una regla sin enviar active y valida los dos importes', async () => {
    vi.mocked(createRule).mockResolvedValue({ ...rule, id: 9, global: true, pochiId: null, active: true })
    const router = open('/app/rules/administrative/new')
    expect((screen.getByLabelText('Importe por un turno') as HTMLInputElement).readOnly).toBe(false)
    expect((screen.getByLabelText('Importe por dos turnos') as HTMLInputElement).readOnly).toBe(false)
    expect((screen.getByLabelText('Vigente desde') as HTMLInputElement).readOnly).toBe(false)
    fireEvent.change(screen.getByLabelText('Importe por un turno'), { target: { value: '20' } })
    fireEvent.change(screen.getByLabelText('Importe por dos turnos'), { target: { value: '10' } })
    fireEvent.change(screen.getByLabelText('Vigente desde'), { target: { value: '2026-01-01' } })
    fireEvent.click(screen.getByRole('button', { name: 'Crear regla activa' }))
    expect(await screen.findByText(/importe de dos turnos debe ser al menos/)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Importe por dos turnos'), { target: { value: '30' } })
    fireEvent.click(screen.getByRole('button', { name: 'Crear regla activa' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/app/rules/administrative/9'))
    expect(vi.mocked(createRule).mock.calls[0][0]).toEqual({ pochiId: null, oneShiftAmount: 20, twoShiftsAmount: 30, validFrom: '2026-01-01', validTo: null })
  })

  it('mantiene los valores originales bloqueados al actualizar vigencia y estado', async () => {
    vi.mocked(updateRule).mockResolvedValue({ ...rule, validTo: '2026-12-31', active: true })
    const router = open('/app/rules/administrative/8/edit')
    expect(await screen.findByText('Ámbito fijo')).toBeTruthy()
    const one = screen.getByLabelText('Importe por un turno') as HTMLInputElement
    const two = screen.getByLabelText('Importe por dos turnos') as HTMLInputElement
    const from = screen.getByLabelText('Vigente desde') as HTMLInputElement
    const to = screen.getByLabelText('Vigente hasta (inclusive, opcional)') as HTMLInputElement
    expect([one.readOnly, two.readOnly, from.readOnly]).toEqual([true, true, true])
    expect([one.value, two.value, from.value]).toEqual(['10.00', '20.00', '2026-01-01'])
    expect(to.readOnly).toBe(false)
    expect((screen.getByLabelText('Estado') as HTMLSelectElement).disabled).toBe(false)
    fireEvent.change(one, { target: { value: '99' } })
    fireEvent.change(two, { target: { value: '100' } })
    fireEvent.change(from, { target: { value: '2025-01-01' } })
    fireEvent.change(to, { target: { value: '2025-12-31' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(await screen.findByText('La fecha final no puede ser anterior a la inicial.')).toBeTruthy()
    expect(updateRule).not.toHaveBeenCalled()
    fireEvent.change(to, { target: { value: '2026-12-31' } })
    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'true' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/app/rules/administrative/8'))
    expect(updateRule).toHaveBeenCalledWith(8, { oneShiftAmount: 10, twoShiftsAmount: 20, validFrom: '2026-01-01', validTo: '2026-12-31', active: true })
  })

  it('envía reactivación por PUT y presenta conflicto sin cambiar el ámbito', async () => {
    vi.mocked(updateRule).mockRejectedValue(new AxiosError('error', undefined, undefined, undefined, { data: { detail: 'An administration fee rule already exists for Pochi 5 during the requested validity period.' }, status: 409, statusText: '', headers: {}, config: { headers: new AxiosHeaders() } }))
    open('/app/rules/administrative/8/edit')
    expect(await screen.findByText('Ámbito fijo')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'true' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(await screen.findByText(/regla activa superpuesta/)).toBeTruthy()
    expect(updateRule).toHaveBeenCalledWith(8, { oneShiftAmount: 10, twoShiftsAmount: 20, validFrom: '2026-01-01', validTo: null, active: true })
  })

  it('muestra la confirmación y permite cancelar sin desactivar', async () => {
    vi.mocked(getRule).mockResolvedValue({ ...rule, active: true })
    open('/app/rules/administrative/8')
    fireEvent.click(await screen.findByRole('button', { name: 'Desactivar' }))
    const dialog = await screen.findByRole('dialog', { name: '¿Desactivar regla administrativa?' })
    expect(within(dialog).getByText('Regla #8')).toBeTruthy()
    expect(within(dialog).getByText(/conservará su vigencia configurada/)).toBeTruthy()
    expect(deactivateRule).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(deactivateRule).not.toHaveBeenCalled()
    expect(screen.getByText('Activa')).toBeTruthy()
  })

  it('desactiva una sola vez, notifica y actualiza el detalle', async () => {
    let finish!: (value: typeof rule) => void
    let active = true
    vi.mocked(getRule).mockImplementation(async () => ({ ...rule, active }))
    vi.mocked(deactivateRule).mockImplementation(() => new Promise((resolve) => { finish = resolve }))
    open('/app/rules/administrative/8')
    fireEvent.click(await screen.findByRole('button', { name: 'Desactivar' }))
    const dialog = await screen.findByRole('dialog')
    const confirm = within(dialog).getByRole('button', { name: 'Desactivar regla' })
    fireEvent.click(confirm)
    fireEvent.click(confirm)
    await waitFor(() => expect(deactivateRule).toHaveBeenCalledTimes(1))
    expect(deactivateRule).toHaveBeenCalledWith(8)
    await waitFor(() => expect(confirm).toHaveProperty('disabled', true))
    expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toHaveProperty('disabled', true)
    active = false
    await act(async () => finish(rule))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getByText('Inactiva')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Desactivar' })).toBeNull()
    expect(toast.success).toHaveBeenCalledWith('Regla administrativa desactivada correctamente.')
    expect(getRule).toHaveBeenCalledTimes(2)
  })

  it('notifica el error y permite reintentar sin cambiar el estado', async () => {
    vi.mocked(getRule).mockResolvedValue({ ...rule, active: true })
    vi.mocked(deactivateRule).mockRejectedValue(new AxiosError('error', undefined, undefined, undefined, { data: { detail: 'Conflicto de regla.' }, status: 409, statusText: '', headers: {}, config: { headers: new AxiosHeaders() } }))
    open('/app/rules/administrative/8')
    fireEvent.click(await screen.findByRole('button', { name: 'Desactivar' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Desactivar regla' }))
    expect((await within(dialog).findByRole('alert')).textContent).toContain('Conflicto de regla.')
    expect(toast.error).toHaveBeenCalledWith('No fue posible desactivar la regla administrativa. Conflicto de regla.')
    expect(within(dialog).getByRole('button', { name: 'Desactivar regla' })).toHaveProperty('disabled', false)
    expect(screen.getByText('Activa')).toBeTruthy()
  })

  it('no ofrece desactivación para una regla inactiva', async () => {
    open('/app/rules/administrative/8')
    expect(await screen.findByText('Inactiva')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Desactivar' })).toBeNull()
  })
})
