// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Avatar, AvatarFallback } from '../src/components/ui/avatar'
import { Button } from '../src/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '../src/components/ui/dropdown-menu'
import {
  Sheet, SheetContent, SheetTitle, SheetTrigger,
} from '../src/components/ui/sheet'

afterEach(cleanup)

describe('Shell UI primitives', () => {
  it('opens and dismisses a sheet with Escape', async () => {
    render(
      <Sheet>
        <SheetTrigger render={<Button />}>Abrir navegación</SheetTrigger>
        <SheetContent>
          <SheetTitle>Navegación</SheetTitle>
        </SheetContent>
      </Sheet>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Abrir navegación' }))
    expect(await screen.findByRole('dialog')).toBeTruthy()
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('renders avatar initials and opens a user menu', async () => {
    render(
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button />}>
          <Avatar><AvatarFallback>AP</AvatarFallback></Avatar>
          Usuario
        </DropdownMenuTrigger>
        <DropdownMenuContent><DropdownMenuItem>Cerrar sesión</DropdownMenuItem></DropdownMenuContent>
      </DropdownMenu>,
    )
    expect(screen.getByText('AP')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Usuario/ }))
    expect(await screen.findByRole('menuitem', { name: 'Cerrar sesión' })).toBeTruthy()
  })
})
