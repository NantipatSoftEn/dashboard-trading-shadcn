import { useAccountDialogs } from '../data/account-dialogs'
import { AccountFormDialog } from './account-form-dialog'
import { DeleteAccountDialog } from './delete-account-dialog'

/** Add / edit / delete dialogs; mounted once in the app layout. */
export function AccountDialogs() {
  const dialog = useAccountDialogs((s) => s.dialog)
  const close = useAccountDialogs((s) => s.close)
  const onOpenChange = (open: boolean) => !open && close()

  if (!dialog) return null
  if (dialog.type === 'delete') {
    return (
      <DeleteAccountDialog
        key={dialog.account.login}
        open
        onOpenChange={onOpenChange}
        account={dialog.account}
      />
    )
  }
  return (
    <AccountFormDialog
      key={dialog.type === 'edit' ? dialog.account.login : 'add'}
      open
      onOpenChange={onOpenChange}
      account={dialog.type === 'edit' ? dialog.account : undefined}
    />
  )
}
