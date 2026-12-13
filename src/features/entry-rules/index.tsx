import { getRouteApi, Link } from '@tanstack/react-router'
import { ChevronDown, Info } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ConfigDrawer } from '@/components/config-drawer'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { RuleDiagram } from './components/rule-diagram'
import { STEPS, type RuleStep } from './lib/rules'
import {
  SCENARIOS,
  type ExampleId,
  type Scenario,
  type Side,
} from './lib/scenario'

const route = getRouteApi('/_authenticated/entry-rules/')

export function EntryRules() {
  const search = route.useSearch()
  const navigate = route.useNavigate()
  const side: Side = search.side ?? 'buy'
  const ex: ExampleId = search.ex ?? 'red'
  const scenario = SCENARIOS[ex]
  const steps = STEPS[ex]

  return (
    <>
      <Header fixed>
        <Search className='me-auto' />
        <ThemeSwitch />
        <ConfigDrawer />
        <ProfileDropdown />
      </Header>

      <Main className='flex flex-1 flex-col gap-4 sm:gap-6'>
        <div className='flex flex-wrap items-end justify-between gap-3'>
          <div>
            <h2 className='text-2xl font-bold tracking-tight'>
              กฎ 8 ข้อการ Entry {side === 'buy' ? 'Buy' : 'Sell'}
            </h2>
            <p className='text-sm text-muted-foreground'>
              ความเข้าใจของ Claude จากสมุดโน้ต Acme Traderist หน้า 8-9 ต้องครบ 8
              ข้อเท่านั้นถึงเข้าเทรด
            </p>
          </div>
          <div className='flex flex-wrap items-center gap-2'>
            <Tabs
              value={ex}
              onValueChange={(v) =>
                navigate({
                  search: (prev) => ({
                    ...prev,
                    ex: v === 'green' ? 'green' : undefined,
                  }),
                })
              }
            >
              <TabsList>
                <TabsTrigger value='red'>
                  ตัวอย่าง 1 ·{' '}
                  {side === 'buy' ? 'ลงก่อนแล้วขึ้น' : 'ขึ้นก่อนแล้วลง'}
                </TabsTrigger>
                <TabsTrigger value='green'>ตัวอย่าง 2 · แบบเดิม</TabsTrigger>
              </TabsList>
            </Tabs>
            <Tabs
              value={side}
              onValueChange={(v) =>
                navigate({
                  search: (prev) => ({
                    ...prev,
                    side: v === 'sell' ? 'sell' : undefined,
                  }),
                })
              }
            >
              <TabsList>
                <TabsTrigger value='buy'>Buy</TabsTrigger>
                <TabsTrigger value='sell'>Sell</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        </div>

        <Alert>
          <Info />
          <AlertTitle>หน้านี้ใช้ตรวจว่าเข้าใจถูกไหม</AlertTitle>
          <AlertDescription>
            <p>
              รูปทุกข้อเป็นราคาจำลองฉากเดียวกันต่อเนื่อง ข้อถัดไปเพิ่มแท่งใหม่
              แท่งของข้อนั้นมีกรอบสีส้ม
              {side === 'sell' && ' ฝั่ง Sell คือรูปฝั่ง Buy กลับหัว'}{' '}
              {ex === 'red'
                ? side === 'buy'
                  ? 'ตัวอย่าง 1 มีขาลงก่อน แท่งอ้างอิงคือแท่งแดงที่ body ยาวที่สุด ด้านบนของมันคือแนวต้านสำคัญที่ข้อ 6 ต้องชนแล้วทะลุ'
                  : 'ตัวอย่าง 1 มีขาขึ้นก่อน แท่งอ้างอิงคือแท่งเขียวที่ body ยาวที่สุด ด้านล่างของมันคือแนวรับสำคัญที่ข้อ 6 ต้องชนแล้วทะลุ'
                : 'ตัวอย่าง 2 คือรูปแบบเดิม ข้อ 6 ชนด้านล่างแท่งอ้างอิง (จุดเปิด) ยังไม่ใช่ด้านบนของแท่งสำคัญตามที่ตกลงใหม่'}{' '}
              ถ้าข้อไหนผิด บอกเลขข้อในแชทได้เลย ส่วน
              &quot;จุดที่โปรแกรมตอนนี้ยังทำต่าง&quot; คือสิ่งที่ต้องแก้ในสัญญาณ
              กฎ 8 ข้อ ของ{' '}
              <Link to='/gold-chart' className='underline underline-offset-2'>
                กราฟทองคำ
              </Link>{' '}
              หลังจากหน้านี้ถูกแล้ว
            </p>
          </AlertDescription>
        </Alert>

        <div className='grid gap-4 lg:grid-cols-2'>
          {steps.map((step) => (
            <RuleCard
              key={`${ex}-${step.num}`}
              step={step}
              side={side}
              scenario={scenario}
              showProgram={ex === 'red'}
            />
          ))}
        </div>

        {ex === 'red' ? (
          <ProgramDiffs steps={steps} />
        ) : (
          <p className='text-sm text-muted-foreground'>
            สัญญาณกฎ 8 ข้อในกราฟทองคำใช้ตัวอย่าง 1 ไม่ได้ใช้ตัวอย่างนี้
          </p>
        )}
      </Main>
    </>
  )
}

function RuleCard({
  step,
  side,
  scenario,
  showProgram,
}: {
  step: RuleStep
  side: Side
  scenario: Scenario
  showProgram: boolean
}) {
  return (
    <Card id={`rule-${step.num}`} className='gap-3'>
      <CardHeader>
        <CardTitle className='flex items-center gap-2 text-lg'>
          <span className='flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full bg-amber-500 px-1.5 text-sm font-bold text-white'>
            {step.num === 0 ? 'อ้างอิง' : step.num}
          </span>
          {step.title[side]}
        </CardTitle>
        {step.book && (
          <p className='text-sm text-muted-foreground'>
            ในสมุด: &ldquo;{step.book[side]}&rdquo;
          </p>
        )}
      </CardHeader>
      <CardContent className='flex flex-col gap-3'>
        <div className='rounded-md border bg-muted/30 p-2'>
          <RuleDiagram step={step} side={side} scenario={scenario} />
        </div>
        <p className='text-sm leading-relaxed'>{step.meaning[side]}</p>
        {showProgram && step.programToday && (
          <p className='text-xs text-muted-foreground'>
            <Badge variant='outline' className='me-1.5'>
              โปรแกรมตอนนี้ยังทำต่าง
            </Badge>
            {step.programToday}
            {side === 'sell' && ' (เขียนแบบฝั่ง Buy ฝั่ง Sell กลับด้าน)'}
          </p>
        )}
        <Collapsible>
          <CollapsibleTrigger asChild>
            <Button
              variant='ghost'
              size='sm'
              className='group -ms-2 h-8 text-muted-foreground'
            >
              <ChevronDown className='size-4 transition-transform group-data-[state=open]:rotate-180' />
              รายละเอียดสำหรับโปรแกรม
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className='flex flex-col gap-2 pt-1 text-sm'>
            <div>
              <p className='font-medium'>เงื่อนไขที่เช็ก</p>
              <ul className='list-disc ps-5 text-muted-foreground'>
                {step.checks.map((c, i) => (
                  <li key={i}>{c[side]}</li>
                ))}
              </ul>
            </div>
            {step.fails.length > 0 && (
              <div>
                <p className='font-medium'>ไม่ผ่าน / ยกเลิกเมื่อ</p>
                <ul className='list-disc ps-5 text-muted-foreground'>
                  {step.fails.map((c, i) => (
                    <li key={i}>{c[side]}</li>
                  ))}
                </ul>
              </div>
            )}
          </CollapsibleContent>
        </Collapsible>
      </CardContent>
    </Card>
  )
}

function ProgramDiffs({ steps }: { steps: RuleStep[] }) {
  const diffs = steps.filter((s) => s.programToday)
  return (
    <Card>
      <CardHeader>
        <CardTitle className='text-lg'>
          จุดที่โปรแกรมตอนนี้ยังทำต่างจากหน้านี้
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className='flex flex-col gap-1.5 text-sm'>
          {diffs.map((s) => (
            <li key={s.num}>
              <a
                href={`#rule-${s.num}`}
                className='font-medium underline-offset-2 hover:underline'
              >
                {s.num === 0 ? 'แท่งอ้างอิง' : `ข้อ ${s.num}`}
              </a>
              <span className='text-muted-foreground'> · {s.programToday}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}
