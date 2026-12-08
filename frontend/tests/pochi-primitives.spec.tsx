// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Badge } from '../src/components/ui/badge'
import { Button } from '../src/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '../src/components/ui/dialog'
import {
  Field,
  FieldDescription,
  FieldLabel,
} from '../src/components/ui/field'
import { Select, SelectTrigger, SelectValue } from '../src/components/ui/select'
import { Table, TableBody, TableCell, TableRow } from '../src/components/ui/table'
import { Toaster } from '../src/components/ui/sonner'

afterEach(cleanup)

describe('Pochi shadcn primitives', () => {
  it('imports and renders the approved components', () => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => undefined,
        removeListener: () => undefined,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        dispatchEvent: () => false,
      }),
    })

    render(
      <>
        <Badge>Activo</Badge>
        <Button>Guardar</Button>
        <Field>
          <FieldLabel>Número económico</FieldLabel>
          <FieldDescription>Identificador del Pochi</FieldDescription>
        </Field>
        <Select>
          <SelectTrigger>
            <SelectValue placeholder="Selecciona" />
          </SelectTrigger>
        </Select>
        <Table>
          <TableBody>
            <TableRow>
              <TableCell>P-01</TableCell>
            </TableRow>
          </TableBody>
        </Table>
        <Dialog>
          <DialogContent>
            <DialogTitle>Confirmar</DialogTitle>
            <DialogDescription>Confirmación de Pochi</DialogDescription>
          </DialogContent>
        </Dialog>
        <Toaster />
      </>,
    )

    expect(screen.getByText('Activo')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeTruthy()
    expect(screen.getByText('Número económico')).toBeTruthy()
  })
})
