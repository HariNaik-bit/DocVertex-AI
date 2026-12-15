import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { ReleaseGate, ReleaseNotice, useRelease, Declarations, declarationsPayload } from '../src/ReleaseAccess'
import { AuthForm } from '../src/pages/Account'
import { authRequest } from '../src/services/api'

vi.mock('../src/services/api', () => ({ authRequest: vi.fn(), request: vi.fn(), login: vi.fn(), logout: vi.fn(), changePassword: vi.fn() }))
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.clearAllMocks() })

test('release policy failure blocks the app', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
  render(<ReleaseGate><div>Private app</div></ReleaseGate>)
  expect(await screen.findByRole('alert')).toBeTruthy()
  expect(screen.queryByText('Private app')).toBeNull()
})
test('preview renders without changing its signup form', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok:true,json:async()=>({restricted:false}) }))
  render(<ReleaseGate><AuthForm register navigate={()=>{}} /></ReleaseGate>)
  expect(await screen.findByText('Create an account')).toBeTruthy()
  expect(screen.queryByLabelText('Invitation')).toBeNull()
})
function RestrictedSignup() {
  const restricted = useRelease()
  return <>{restricted && <ReleaseNotice />}<AuthForm register navigate={() => {}} /></>
}

test('production displays privacy and requires invitation plus all consent declarations', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ok:true,json:async()=>({restricted:true})}))
  authRequest.mockResolvedValue({})
  render(<ReleaseGate><RestrictedSignup /></ReleaseGate>)
  const invitation=await screen.findByLabelText('Invitation')
  expect(invitation.required).toBe(true)
  const notice = screen.getByRole('complementary', { name: 'Privacy and eligibility' })
  expect(notice.querySelector('details').open).toBe(false)
  expect(within(notice).getByText(/Developer demo for adults in India only/)).toBeTruthy()
  const form = invitation.closest('form')
  expect(within(form).getByText(/human reviewers may read them/)).toBeTruthy()
  expect(within(form).getByRole('link', { name: 'Read Gemini API terms' }).getAttribute('href')).toBe('https://aistudio.google.com/docs/terms')
  expect(within(form).getByRole('checkbox', { name: /I consent to Gemini/ }).getAttribute('aria-describedby')).toBe('release-gemini-disclosure')
  const boxes=screen.getAllByRole('checkbox')
  expect(boxes).toHaveLength(4)
  for(const box of boxes) { expect(box.required).toBe(true);fireEvent.click(box) }
  fireEvent.change(invitation,{target:{value:'synthetic'.repeat(8)}})
  fireEvent.change(screen.getByLabelText('Full name'),{target:{value:'Sample Adult'}})
  fireEvent.change(screen.getByLabelText('Email address'),{target:{value:'adult@example.com'}})
  fireEvent.change(screen.getByLabelText('Password',{exact:true}),{target:{value:'SyntheticPassword123'}})
  fireEvent.change(screen.getByLabelText('Confirm password'),{target:{value:'SyntheticPassword123'}})
  fireEvent.submit(screen.getByRole('button',{name:'Create account'}).closest('form'))
  expect(authRequest).toHaveBeenCalledWith('register',expect.objectContaining({
    adult:true,india:true,non_sensitive:true,consent:true,invitation:'synthetic'.repeat(8),
  }))
})
test('unchecked declarations are explicit false values', () => {
  render(<form><Declarations /></form>)
  const data=declarationsPayload(screen.getByLabelText('Invitation').closest('form'))
  expect(data.adult).toBe(false)
  expect(data.consent).toBe(false)
})

test('privacy notice uses a compact disclosure with the complete policy in its details', () => {
  render(<ReleaseNotice />)
  const details = screen.getByRole('complementary').querySelector('details')
  expect(details.open).toBe(false)
  expect(details.querySelector('summary').textContent).toMatch(/nonsensitive PDFs.*Google may use or review/)
  details.open = true
  expect(screen.getByRole('heading', { name: 'Adult developer demonstration in India' })).toBeTruthy()
  expect(screen.getByText(/human reviewers may read them/)).toBeTruthy()
  expect(screen.getByText(/operator review and an invitation/)).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Read Gemini API terms' })).toBeTruthy()
})
