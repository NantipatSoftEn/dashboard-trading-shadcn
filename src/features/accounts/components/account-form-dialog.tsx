import { z } from 'zod'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertCircle, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/password-input'
import { type TradingAccount } from '@/features/trades/data/types'
import { useSaveAccount, useSyncKey } from '../data/mutations'
import { useSelectedAccountStore } from '../data/selected-account'

const formSchema = z
  .object({
    isEdit: z.boolean(),
    login: z
      .string()
      .trim()
      .regex(/^\d{1,19}$/, 'ใส่เลขบัญชี MT5 (ตัวเลขเท่านั้น)'),
    server: z.string().trim().min(1, 'ใส่ชื่อเซิร์ฟเวอร์ตามที่เห็นในแอป MT5'),
    nickname: z.string().max(60),
    broker_tz: z
      .string()
      .trim()
      .regex(
        /^(ny|NY|[+-]?\d{1,2}(\.\d+)?)$/,
        'ใส่ ny หรือตัวเลขชั่วโมง เช่น 2, 3, 0'
      ),
    password: z.string(),
  })
  .refine((v) => v.isEdit || v.password.length > 0, {
    message: 'ใส่รหัส investor',
    path: ['password'],
  })

type FormValues = z.infer<typeof formSchema>

type AccountFormDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Set when editing */
  account?: TradingAccount
}

export function AccountFormDialog({
  open,
  onOpenChange,
  account,
}: AccountFormDialogProps) {
  const isEdit = !!account
  const syncKey = useSyncKey(open)
  const save = useSaveAccount(isEdit ? 'edit' : 'add')
  const select = useSelectedAccountStore((s) => s.select)
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      isEdit,
      login: account ? String(account.login) : '',
      server: account?.server ?? '',
      nickname: account?.nickname ?? '',
      broker_tz: account?.broker_tz ?? 'ny',
      password: '',
    },
  })

  const noKey = syncKey.isSuccess && syncKey.data === null
  const password = useWatch({ control: form.control, name: 'password' })
  const blocked = noKey && (!isEdit || password.length > 0)

  const onSubmit = async (values: FormValues) => {
    try {
      await save.mutateAsync({
        input: { ...values, login: Number(values.login) },
        publicKey: syncKey.data ?? null,
      })
    } catch {
      return // the mutation already showed the error
    }
    if (!isEdit) select(Number(values.login))
    toast.success(
      isEdit
        ? 'บันทึกแล้ว'
        : 'เพิ่มบัญชีแล้ว จะ sync ในรอบถัดไปของ mt5-sync (ทุก 15 นาที)'
    )
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-md'>
        <DialogHeader className='text-start'>
          <DialogTitle>
            {isEdit ? `แก้ไขบัญชี #${account.login}` : 'เพิ่มบัญชี MT5'}
          </DialogTitle>
          <DialogDescription>
            รหัสผ่านถูกเข้ารหัสในเบราว์เซอร์ก่อนส่ง มีแต่คอมที่รัน mt5-sync
            ที่ถอดได้ หน้าเว็บอ่านกลับไม่ได้
          </DialogDescription>
        </DialogHeader>

        {noKey && (
          <Alert>
            <AlertCircle />
            <AlertTitle>ยังไม่มีกุญแจจากคอม</AlertTitle>
            <AlertDescription>
              รัน run_sync.bat เวอร์ชันใหม่บนคอมที่ลง MT5 หนึ่งครั้งก่อน
              สคริปต์จะสร้างกุญแจเข้ารหัสให้ แล้วกลับมาเพิ่มบัญชีได้
            </AlertDescription>
          </Alert>
        )}

        <Form {...form}>
          <form
            id='account-form'
            onSubmit={form.handleSubmit(onSubmit)}
            className='space-y-4'
          >
            <FormField
              control={form.control}
              name='login'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>เลขบัญชี (login)</FormLabel>
                  <FormControl>
                    <Input
                      inputMode='numeric'
                      autoComplete='off'
                      placeholder='เช่น 12345678'
                      disabled={isEdit}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name='server'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>เซิร์ฟเวอร์</FormLabel>
                  <FormControl>
                    <Input
                      autoComplete='off'
                      placeholder='เช่น Exness-MT5Real8'
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name='nickname'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>ชื่อเล่น (ไม่ใส่ก็ได้)</FormLabel>
                  <FormControl>
                    <Input
                      autoComplete='off'
                      placeholder='เช่น EA Gold, Prop 100k'
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name='password'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>รหัส investor</FormLabel>
                  <FormControl>
                    <PasswordInput
                      autoComplete='new-password'
                      placeholder={
                        isEdit
                          ? account.has_password
                            ? 'เว้นว่างถ้าไม่เปลี่ยน'
                            : 'ยังไม่มีรหัส ใส่เพื่อให้ sync ได้'
                          : ''
                      }
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>
                    ใช้ investor password (ดูได้อย่างเดียว เปิดปิดออเดอร์ไม่ได้)
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name='broker_tz'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>เวลาเซิร์ฟเวอร์โบรกเกอร์</FormLabel>
                  <FormControl>
                    <Input autoComplete='off' {...field} />
                  </FormControl>
                  <FormDescription>
                    ny = GMT+2 หน้าหนาว / GMT+3 หน้าร้อน (โบรกเกอร์ส่วนใหญ่)
                    หรือใส่ชั่วโมงคงที่ เช่น 2, 3, 0
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          </form>
        </Form>

        <DialogFooter>
          <Button variant='outline' onClick={() => onOpenChange(false)}>
            ยกเลิก
          </Button>
          <Button
            type='submit'
            form='account-form'
            disabled={save.isPending || blocked || syncKey.isPending}
          >
            {save.isPending && <Loader2 className='animate-spin' />}
            {isEdit ? 'บันทึก' : 'เพิ่มบัญชี'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
