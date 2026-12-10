import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { accountLabel } from '@/features/accounts/lib/account'
import { describeTradingError } from '@/features/trades/data/queries'
import { type TradingAccount } from '@/features/trades/data/types'
import { type PriceSource, useSavePriceSource } from '../data/queries'

const AUTO = 'auto'

type PriceSourceDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  source: PriceSource | null
  accounts: TradingAccount[]
}

/** Which account and symbol mt5-sync pulls the gold candles from. */
export function PriceSourceDialog({
  open,
  onOpenChange,
  source,
  accounts,
}: PriceSourceDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-md'>
        {open && (
          <PriceSourceForm
            source={source}
            accounts={accounts}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function PriceSourceForm({
  source,
  accounts,
  onDone,
}: {
  source: PriceSource | null
  accounts: TradingAccount[]
  onDone: () => void
}) {
  const [login, setLogin] = useState(
    source?.account_login ? String(source.account_login) : AUTO
  )
  const [symbol, setSymbol] = useState(source?.symbol ?? '')
  const save = useSavePriceSource()

  const onSave = async () => {
    try {
      await save.mutateAsync({
        account_login: login === AUTO ? null : Number(login),
        symbol: symbol.trim() || null,
      })
      toast.success('บันทึกแล้ว แท่งเทียนจะใช้ค่านี้ตั้งแต่ sync รอบถัดไป')
      onDone()
    } catch (e) {
      toast.error(describeTradingError(e))
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>แหล่งราคา</DialogTitle>
        <DialogDescription>
          mt5-sync ดึงแท่งเทียนทองคำจากบัญชีนี้ทุกครั้งที่รัน run_sync.bat
        </DialogDescription>
      </DialogHeader>

      <div className='grid gap-4 py-2'>
        <div className='grid gap-2'>
          <Label htmlFor='price-source-account'>บัญชี</Label>
          <Select value={login} onValueChange={setLogin}>
            <SelectTrigger id='price-source-account' className='w-full'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={AUTO}>
                อัตโนมัติ (บัญชีแรกที่ sync อยู่)
              </SelectItem>
              {accounts.map((a) => (
                <SelectItem key={a.login} value={String(a.login)}>
                  {accountLabel(a)} · {a.company ?? a.server}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className='grid gap-2'>
          <Label htmlFor='price-source-symbol'>Symbol</Label>
          <Input
            id='price-source-symbol'
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            placeholder='เว้นว่าง = หาให้เอง (XAUUSD, XAUUSDm, GOLD ...)'
          />
          <p className='text-xs text-muted-foreground'>
            ใส่ชื่อให้ตรงกับใน Market Watch ของ MT5 ถ้าหาเองไม่เจอ
            {source?.resolved_symbol
              ? ` ตอนนี้ใช้ ${source.resolved_symbol}`
              : ''}
          </p>
        </div>
      </div>

      <DialogFooter>
        <Button variant='outline' onClick={onDone}>
          ยกเลิก
        </Button>
        <Button onClick={onSave} disabled={save.isPending}>
          {save.isPending && <Loader2 className='size-4 animate-spin' />}
          บันทึก
        </Button>
      </DialogFooter>
    </>
  )
}
