import { useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { toast } from 'sonner'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { type TradingAccount } from '@/features/trades/data/types'
import { useDeleteAccount } from '../data/mutations'
import { accountLabel } from '../lib/account'

type DeleteAccountDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  account: TradingAccount
}

/** Delete an account and all its trade history; the user types the login to confirm. */
export function DeleteAccountDialog({
  open,
  onOpenChange,
  account,
}: DeleteAccountDialogProps) {
  const [typed, setTyped] = useState('')
  const remove = useDeleteAccount()
  const matches = typed.trim() === String(account.login)

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      destructive
      disabled={!matches}
      isLoading={remove.isPending}
      confirmText='ลบถาวร'
      cancelBtnText='ยกเลิก'
      title={
        <span className='text-destructive'>
          <AlertTriangle className='me-1 inline-block stroke-destructive' />{' '}
          ลบบัญชี {accountLabel(account)}
        </span>
      }
      handleConfirm={() =>
        remove.mutate(account.login, {
          onSuccess: () => {
            toast.success(`ลบบัญชี #${account.login} แล้ว`)
            onOpenChange(false)
          },
        })
      }
      desc={
        <div className='space-y-4'>
          <p>
            ประวัติการเทรดทั้งหมดของบัญชี #{account.login} จะถูกลบออกจาก
            Supabase และกู้คืนไม่ได้ ถ้าแค่ไม่อยากให้ sync ต่อ ใช้ "หยุด sync"
            แทน ประวัติจะยังอยู่
          </p>
          <div className='space-y-2'>
            <Label htmlFor='confirm-login'>
              พิมพ์เลขบัญชี {account.login} เพื่อยืนยัน
            </Label>
            <Input
              id='confirm-login'
              inputMode='numeric'
              autoComplete='off'
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
            />
          </div>
        </div>
      }
    />
  )
}
