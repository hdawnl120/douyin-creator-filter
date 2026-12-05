"use client";

import { useMemo, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { WEIGHT_LABELS } from "@/lib/defaults";
import { formatCount, formatFollowers, formatYuan } from "@/lib/format";
import { plannedMix } from "@/lib/screen";
import type { AppConfig, Creator, ScoreKey, ScoredCreator, ScreenResult } from "@/lib/types";
import { UNVERIFIED_LABEL, sourceLabel, verificationLabel } from "@/lib/types";
import { Field, NativeSelect, Notice, SectionTitle, VerifyBadge } from "./bits";

const SCORE_KEYS = Object.keys(WEIGHT_LABELS) as ScoreKey[];

type SortKey = "score" | "followers" | "likes";
type ResultTab = "recommended" | "waitlist" | "rejected";

export function ScreenView({
  config,
  pool,
  result,
  stale,
  busy,
  onChange,
  onScreen,
  onImport,
  onLoadSample,
  onSave,
  onExport,
  onDownloadSample,
  onAddPublic,
  onRemove,
  onClearPool,
}: {
  config: AppConfig;
  pool: Creator[];
  result: ScreenResult | null;
  stale: boolean;
  busy: boolean;
  onChange: (next: AppConfig) => void;
  onScreen: () => void;
  onImport: (file: File, mode: "xingtu" | "open") => void;
  onLoadSample: () => void;
  onSave: () => void;
  onExport: (format: "xlsx" | "csv") => void;
  onDownloadSample: () => void;
  onAddPublic: (creator: Creator) => void;
  onRemove: (id: string) => void;
  onClearPool: () => void;
}) {
  const xingtuRef = useRef<HTMLInputElement>(null);
  const openRef = useRef<HTMLInputElement>(null);
  const [adding, setAdding] = useState(false);
  const plan = plannedMix(config.targetCount, config.smallAccountRatio);
  const verified = pool.filter((item) => item.source === "xingtu").length;
  const enabledTypes = config.contentTypes.filter((item) => item.enabled);

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(18rem,0.8fr)]">
        <section className="order-2 rounded-xl bg-card p-4 ring-1 ring-foreground/10 lg:order-1">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold">本次条件</h2>
              <p className="mt-1 text-sm text-muted-foreground">改数字和勾选即可，不用改程序。筛选时会按这里的规则执行。</p>
            </div>
            <Button type="button" variant="outline" onClick={onSave} disabled={busy}>
              保存条件
            </Button>
          </div>
          <div className="grid gap-6">
            <div>
              <SectionTitle index="01" title="粉丝区间与大小号配比" />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="粉丝下限" hint="留空表示不限">
                  <Input
                    type="number"
                    min={0}
                    value={config.followerMin ?? ""}
                    onChange={(event) => onChange({ ...config, followerMin: numberOrNull(event.target.value) })}
                  />
                </Field>
                <Field label="粉丝上限" hint="留空表示不限">
                  <Input
                    type="number"
                    min={0}
                    value={config.followerMax ?? ""}
                    onChange={(event) => onChange({ ...config, followerMax: numberOrNull(event.target.value) })}
                  />
                </Field>
                <Field label="小号粉丝上限" hint="小于等于这个数算小号">
                  <Input
                    type="number"
                    min={0}
                    value={config.smallAccountThreshold}
                    onChange={(event) => onChange({ ...config, smallAccountThreshold: Number(event.target.value) })}
                  />
                </Field>
                <Field label="小号目标占比（%）" hint={`推荐 ${config.targetCount} 人时，约为 ${plan.small} 个小号、${plan.large} 个大号`}>
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    value={Math.round(config.smallAccountRatio * 1000) / 10}
                    onChange={(event) => onChange({ ...config, smallAccountRatio: Number(event.target.value) / 100 })}
                  />
                </Field>
                <Field label="推荐人数">
                  <Input
                    type="number"
                    min={1}
                    max={500}
                    value={config.targetCount}
                    onChange={(event) => onChange({ ...config, targetCount: Number(event.target.value) })}
                  />
                </Field>
              </div>
            </div>

            <div>
              <SectionTitle index="02" title="平均点赞" />
              <Field label="平均点赞下限" hint="留空表示不卡点赞">
                <Input
                  type="number"
                  min={0}
                  value={config.avgLikesMin ?? ""}
                  onChange={(event) => onChange({ ...config, avgLikesMin: numberOrNull(event.target.value) })}
                />
              </Field>
            </div>

            <div>
              <SectionTitle index="03" title="账号类型 / 内容方向" />
              {enabledTypes.length === 0 ? (
                <p className="text-sm text-muted-foreground">词表是空的。到「规则表」里加上类型。</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {enabledTypes.map((item) => {
                    const selected = config.selectedContentTypes.includes(item.name);
                    return (
                      <button
                        key={item.name}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => toggleName(config.selectedContentTypes, item.name, (selectedContentTypes) => onChange({ ...config, selectedContentTypes }))}
                        className={
                          selected
                            ? "rounded-full bg-primary px-3 py-1 text-sm text-primary-foreground"
                            : "rounded-full bg-muted px-3 py-1 text-sm text-foreground"
                        }
                      >
                        {item.name}
                      </button>
                    );
                  })}
                </div>
              )}
              <p className="mt-2 text-xs leading-5 text-muted-foreground">不选任何类型时，不按方向过滤。可多选。</p>
            </div>

            <div>
              <SectionTitle index="04" title="口播长视频" />
              <label className="mb-3 flex items-center gap-2 text-sm">
                <Checkbox
                  checked={config.requireSpokenLongform}
                  onCheckedChange={(checked) => onChange({ ...config, requireSpokenLongform: checked })}
                />
                必须有口播出镜的长视频，排除纯短视频和纯图文
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="长视频秒数门槛" hint="最长视频达到这个秒数才算长视频。默认 20，即「不是全是 20 秒以内」。">
                  <Input
                    type="number"
                    min={1}
                    value={config.longformCutoffSec}
                    onChange={(event) => onChange({ ...config, longformCutoffSec: Number(event.target.value) })}
                  />
                </Field>
                <Field label="口播占比下限（%）">
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    value={Math.round(config.minOralShare * 1000) / 10}
                    onChange={(event) => onChange({ ...config, minOralShare: Number(event.target.value) / 100 })}
                  />
                </Field>
              </div>
            </div>

            <div>
              <SectionTitle index="05" title="受众画像" />
              <p className="mb-3 text-xs leading-5 text-muted-foreground">留空则不筛选，也不影响得分。填写后只轻轻影响排序，不会把人直接刷掉。</p>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="年龄">
                  <NativeSelect value={config.audienceAge} onChange={(event) => onChange({ ...config, audienceAge: event.target.value })}>
                    <option value="">不限</option>
                    {config.ageOptions.map((item) => (
                      <option key={item} value={item}>{item}</option>
                    ))}
                  </NativeSelect>
                </Field>
                <Field label="性别">
                  <NativeSelect value={config.audienceGender} onChange={(event) => onChange({ ...config, audienceGender: event.target.value })}>
                    <option value="">不限</option>
                    {config.genderOptions.map((item) => (
                      <option key={item} value={item}>{item}</option>
                    ))}
                  </NativeSelect>
                </Field>
                <Field label="消费倾向">
                  <NativeSelect value={config.audienceSpending} onChange={(event) => onChange({ ...config, audienceSpending: event.target.value })}>
                    <option value="">不限</option>
                    {config.spendingOptions.map((item) => (
                      <option key={item} value={item}>{item}</option>
                    ))}
                  </NativeSelect>
                </Field>
              </div>
            </div>

            <div>
              <SectionTitle index="06" title="报价与下单" />
              <div className="grid gap-2 text-sm">
                <label className="flex items-center gap-2">
                  <Checkbox checked={config.preferQuote} onCheckedChange={(checked) => onChange({ ...config, preferQuote: checked })} />
                  优先有星图报价、且能直接下单的达人（影响得分，不直接淘汰）
                </label>
                <label className="flex items-center gap-2">
                  <Checkbox checked={config.requireQuote} onCheckedChange={(checked) => onChange({ ...config, requireQuote: checked })} />
                  必须有报价
                </label>
                <label className="flex items-center gap-2">
                  <Checkbox checked={config.requireCanOrder} onCheckedChange={(checked) => onChange({ ...config, requireCanOrder: checked })} />
                  必须可直接下单
                </label>
              </div>
            </div>

            <div>
              <SectionTitle index="07" title="对标账号" />
              {config.references.length === 0 ? (
                <p className="text-sm text-muted-foreground">还没有对标。到「规则表」添加后，风格分会按标签和类型相似度计算。</p>
              ) : (
                <div className="grid gap-2">
                  {config.references.map((item) => (
                    <label key={item.id} className="flex items-start gap-2 text-sm">
                      <Checkbox
                        className="mt-0.5"
                        checked={config.selectedReferenceIds.includes(item.id)}
                        onCheckedChange={(checked) => {
                          const selectedReferenceIds = checked
                            ? [...config.selectedReferenceIds, item.id]
                            : config.selectedReferenceIds.filter((id) => id !== item.id);
                          onChange({ ...config, selectedReferenceIds });
                        }}
                      />
                      <span>
                        <span className="font-medium">{item.nickname}</span>
                        <span className="text-muted-foreground"> · {item.accountTypes.join("、") || "未标类型"} · {item.styleTags.join("、") || "无标签"}</span>
                      </span>
                    </label>
                  ))}
                </div>
              )}
              <p className="mt-2 text-xs leading-5 text-muted-foreground">一个都不选时，风格分不参与打分。</p>
            </div>
          </div>
        </section>

        <section className="order-1 rounded-xl bg-card p-4 ring-1 ring-foreground/10 lg:order-2 lg:sticky lg:top-4 lg:self-start">
          <h2 className="text-base font-semibold">达人池</h2>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            当前 {pool.length} 人，星图 {verified} 人，公开渠道 {pool.length - verified} 人。导入会替换整池。
          </p>
          <div className="mt-3 grid gap-2">
            <Button type="button" onClick={onScreen} disabled={busy || pool.length === 0}>
              {busy ? "正在筛选…" : "开始筛选"}
            </Button>
            <Button type="button" variant="outline" onClick={() => xingtuRef.current?.click()} disabled={busy}>
              导入星图导出
            </Button>
            <Button type="button" variant="outline" onClick={() => openRef.current?.click()} disabled={busy}>
              导入候选表
            </Button>
            <Button type="button" variant="outline" onClick={onLoadSample} disabled={busy}>
              加载示例达人池
            </Button>
            <Button type="button" variant="outline" onClick={onDownloadSample} disabled={busy}>
              下载示例表格
            </Button>
            <Button type="button" variant="secondary" onClick={() => setAdding(true)} disabled={busy}>
              添加公开渠道候选
            </Button>
            <Button type="button" variant="ghost" onClick={onClearPool} disabled={busy || pool.length === 0}>
              清空达人池
            </Button>
          </div>
          <input
            ref={xingtuRef}
            type="file"
            accept=".xlsx,.csv,.txt"
            className="hidden"
            onChange={(event) => takeFile(event, (file) => onImport(file, "xingtu"))}
          />
          <input
            ref={openRef}
            type="file"
            accept=".xlsx,.csv,.txt"
            className="hidden"
            onChange={(event) => takeFile(event, (file) => onImport(file, "open"))}
          />
          <p className="mt-3 text-xs leading-5 text-muted-foreground">
            「导入星图导出」里如果没有来源列，整表视为已核验。「导入候选表」里没有来源列的行视为未核验。表头可以用昵称、达人昵称、粉丝数、均赞、垂类这些常见写法。
          </p>
          <div className="mt-3 max-h-80 overflow-auto rounded-lg border">
            {pool.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">达人池是空的。加载示例，或导入一份星图导出。</p>
            ) : (
              <>
              <ul className="divide-y md:hidden">
                {pool.map((creator) => (
                  <li key={creator.id} className="flex items-start justify-between gap-3 p-3">
                    <div className="min-w-0">
                      <div className="font-medium break-words">{creator.nickname}</div>
                      <div className="text-xs leading-5 text-muted-foreground">
                        {formatFollowers(creator.followers)} · {creator.accountTypes.join("、") || "未标类型"}
                      </div>
                      <div className="mt-1"><VerifyBadge label={verificationLabel(creator.source)} /></div>
                    </div>
                    <Button type="button" variant="ghost" size="xs" onClick={() => onRemove(creator.id)}>
                      移除
                    </Button>
                  </li>
                ))}
              </ul>
              <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>昵称</TableHead>
                    <TableHead>粉丝</TableHead>
                    <TableHead>核验</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pool.map((creator) => (
                    <TableRow key={creator.id}>
                      <TableCell className="whitespace-normal">
                        <div className="font-medium">{creator.nickname}</div>
                        <div className="text-xs text-muted-foreground">{creator.accountTypes.join("、") || "未标类型"}</div>
                      </TableCell>
                      <TableCell>{formatFollowers(creator.followers)}</TableCell>
                      <TableCell><VerifyBadge label={verificationLabel(creator.source)} /></TableCell>
                      <TableCell>
                        <Button type="button" variant="ghost" size="xs" onClick={() => onRemove(creator.id)}>
                          移除
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              </div>
              </>
            )}
          </div>
        </section>
      </div>

      <Results result={result} stale={stale} busy={busy} onExport={onExport} />
      <PublicDialog open={adding} onOpenChange={setAdding} onAdd={onAddPublic} />
    </div>
  );
}

function Results({
  result,
  stale,
  busy,
  onExport,
}: {
  result: ScreenResult | null;
  stale: boolean;
  busy: boolean;
  onExport: (format: "xlsx" | "csv") => void;
}) {
  const [tab, setTab] = useState<ResultTab>("recommended");
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("score");
  const rows = useMemo(() => {
    if (!result) return [];
    const source = tab === "recommended" ? result.recommended : tab === "waitlist" ? result.waitlist : result.rejected;
    const filtered = source.filter((item) => !query.trim() || item.creator.nickname.includes(query.trim()));
    return [...filtered].sort((a, b) => {
      if (sortKey === "followers") return b.creator.followers - a.creator.followers;
      if (sortKey === "likes") return b.creator.avgLikes - a.creator.avgLikes;
      return b.score - a.score || b.creator.avgLikes - a.creator.avgLikes;
    });
  }, [query, result, sortKey, tab]);

  if (!result) {
    return (
      <section className="rounded-xl bg-card p-6 ring-1 ring-foreground/10">
        <h2 className="text-base font-semibold">推荐名单</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">还没有筛选结果。确认达人池和条件后，点「开始筛选」。</p>
      </section>
    );
  }

  const publicCount = result.recommended.filter((item) => item.creator.source === "public").length;
  const groups = reasonGroups(result.rejected);

  return (
    <section className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-base font-semibold">推荐名单</h2>
          <p className="mt-1 text-sm text-muted-foreground">按匹配得分从高到低排列。优先级序号是本次入选后的名次。</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={() => onExport("xlsx")} disabled={busy || stale || result.recommended.length === 0}>
            导出 Excel
          </Button>
          <Button type="button" variant="outline" onClick={() => onExport("csv")} disabled={busy || stale || result.recommended.length === 0}>
            导出 CSV
          </Button>
        </div>
      </div>

      <div className="mt-3">
        <Notice tone={result.mix.met ? "ok" : "warn"}>{result.mix.summary}</Notice>
      </div>
      {publicCount > 0 ? (
        <div className="mt-3">
          <Notice tone="warn">
            推荐名单里有 {publicCount} 位来自公开渠道，核验状态为「{UNVERIFIED_LABEL}」。他们只是风格候选，不是已确认的正式人选。
          </Notice>
        </div>
      ) : null}
      {stale ? (
        <div className="mt-3">
          <Notice tone="info">条件和达人池已经改过，下面仍是上一次的结果。重新筛选后才能导出。</Notice>
        </div>
      ) : null}

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="入选" value={`${result.mix.selectedCount} / ${result.mix.targetCount}`} />
        <Stat label="小号" value={`${result.mix.actualSmall} / ${result.mix.requestedSmall}`} />
        <Stat label="大号" value={`${result.mix.actualLarge} / ${result.mix.requestedLarge}`} />
        <Stat label="通过硬性条件" value={String(result.mix.passedCount)} />
      </div>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-2">
          <TabButton active={tab === "recommended"} onClick={() => setTab("recommended")}>推荐 {result.recommended.length}</TabButton>
          <TabButton active={tab === "waitlist"} onClick={() => setTab("waitlist")}>通过未入选 {result.waitlist.length}</TabButton>
          <TabButton active={tab === "rejected"} onClick={() => setTab("rejected")}>未通过 {result.rejected.length}</TabButton>
        </div>
        <div className="flex flex-1 gap-2 sm:justify-end">
          <Input value={query} placeholder="搜昵称" onChange={(event) => setQuery(event.target.value)} className="sm:max-w-48" />
          <NativeSelect value={sortKey} onChange={(event) => setSortKey(event.target.value as SortKey)} className="w-auto">
            <option value="score">按得分</option>
            <option value="followers">按粉丝</option>
            <option value="likes">按均赞</option>
          </NativeSelect>
        </div>
      </div>

      {tab === "rejected" && groups.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {groups.map((item) => (
            <span key={item.label} className="rounded-full bg-muted px-2 py-1 text-xs">
              {item.label} {item.count}
            </span>
          ))}
        </div>
      ) : null}

      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">{tab === "recommended" ? "这一轮没有入选达人。" : "没有符合的行。"}</p>
      ) : (
        <>
          <div className="mt-4 hidden md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{tab === "rejected" ? "未通过原因" : "优先级"}</TableHead>
                  <TableHead>昵称</TableHead>
                  <TableHead>粉丝量</TableHead>
                  <TableHead>平均点赞</TableHead>
                  <TableHead>账号类型</TableHead>
                  <TableHead>内容形式</TableHead>
                  <TableHead>口播占比</TableHead>
                  <TableHead>画像匹配度</TableHead>
                  <TableHead>意向等级</TableHead>
                  <TableHead>是否有报价</TableHead>
                  <TableHead>得分</TableHead>
                  <TableHead>核验状态</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((item) => (
                  <TableRow key={item.creator.id}>
                    <TableCell className="max-w-56 whitespace-normal">
                      {item.passed ? (
                        <span>{item.priorityRank ? `${item.priorityRank} · ` : ""}{item.priorityLabel}</span>
                      ) : (
                        item.rejectReasons.join("；")
                      )}
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      <div className="font-medium">{item.creator.nickname}</div>
                      <div className="text-xs text-muted-foreground">{item.sizeBand} · {item.listRole}</div>
                      {item.creator.notes ? <div className="mt-1 max-w-52 text-xs text-muted-foreground">{item.creator.notes}</div> : null}
                      {item.warnings.length > 0 ? <div className="mt-1 max-w-52 text-xs text-amber-800">{item.warnings.join("；")}</div> : null}
                      {item.passed ? <Breakdown item={item} /> : null}
                    </TableCell>
                    <TableCell>{formatFollowers(item.creator.followers)}</TableCell>
                    <TableCell>{formatCount(item.creator.avgLikes)}</TableCell>
                    <TableCell className="whitespace-normal">{item.creator.accountTypes.join("、") || "—"}</TableCell>
                    <TableCell className="max-w-40 whitespace-normal">{item.contentFormDisplay}</TableCell>
                    <TableCell>{item.oralShareLabel}</TableCell>
                    <TableCell>{item.audienceMatchLabel}</TableCell>
                    <TableCell>{item.intentLevel}</TableCell>
                    <TableCell>
                      {item.quoteLabel}
                      {item.creator.hasQuote && item.creator.quoteAmount != null ? (
                        <div className="text-xs text-muted-foreground">{formatYuan(item.creator.quoteAmount)}{item.creator.canOrder ? " · 可下单" : " · 不可直接下单"}</div>
                      ) : null}
                    </TableCell>
                    <TableCell>{item.passed ? item.score : "—"}</TableCell>
                    <TableCell className="whitespace-normal"><VerifyBadge label={item.verificationLabel} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="mt-4 grid gap-3 md:hidden">
            {rows.map((item) => (
              <article key={item.creator.id} className="rounded-lg border p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-medium">{item.creator.nickname}</h3>
                    <p className="text-xs text-muted-foreground">
                      {item.passed ? `${item.priorityRank ? `${item.priorityRank} · ` : ""}${item.priorityLabel}` : item.rejectReasons.join("；")}
                    </p>
                  </div>
                  <span className="text-sm font-medium">{item.passed ? item.score : "—"}</span>
                </div>
                <div className="mt-2">
                  <div className="text-xs text-muted-foreground">核验状态</div>
                  <VerifyBadge label={item.verificationLabel} />
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                  <Meta label="粉丝量" value={`${formatFollowers(item.creator.followers)} · ${item.sizeBand}`} />
                  <Meta label="平均点赞" value={formatCount(item.creator.avgLikes)} />
                  <Meta label="账号类型" value={item.creator.accountTypes.join("、") || "—"} />
                  <Meta label="内容形式" value={item.contentFormDisplay} />
                  <Meta label="口播占比" value={item.oralShareLabel} />
                  <Meta label="画像匹配度" value={item.audienceMatchLabel} />
                  <Meta label="意向等级" value={item.intentLevel} />
                  <Meta
                    label="是否有报价"
                    value={
                      item.creator.hasQuote && item.creator.quoteAmount != null
                        ? `${item.quoteLabel} ${formatYuan(item.creator.quoteAmount)}${item.creator.canOrder ? "，可下单" : ""}`
                        : item.quoteLabel
                    }
                  />
                </dl>
                {item.creator.notes ? <p className="mt-2 text-xs leading-5 text-muted-foreground">备注：{item.creator.notes}</p> : null}
                {item.passed ? <Breakdown item={item} /> : null}
              </article>
            ))}
          </div>
        </>
      )}
      <p className="mt-3 text-xs leading-5 text-muted-foreground">
        Excel 含推荐名单、通过未入选、未通过、配比说明四个工作表。CSV 是推荐名单，并带配比说明列。来源为{sourceLabel("public")}的行，核验状态固定是「{UNVERIFIED_LABEL}」。
      </p>
    </section>
  );
}

function Breakdown({ item }: { item: ScoredCreator }) {
  const parts = SCORE_KEYS.filter((key) => item.breakdown[key] != null);
  if (parts.length === 0) return null;
  return (
    <details className="mt-2">
      <summary className="cursor-pointer text-xs text-muted-foreground">得分明细 · 风格 {item.styleMatch ?? "未参与"}</summary>
      <div className="mt-2 grid gap-1.5">
        {parts.map((key) => (
          <div key={key} className="grid grid-cols-[5.5rem_1fr_2rem] items-center gap-2 text-xs">
            <span>{WEIGHT_LABELS[key]}</span>
            <span className="h-1.5 overflow-hidden rounded-full bg-muted">
              <span className="block h-full bg-primary" style={{ width: `${item.breakdown[key] ?? 0}%` }} />
            </span>
            <span className="text-right">{item.breakdown[key]}</span>
          </div>
        ))}
      </div>
    </details>
  );
}

function PublicDialog({
  open,
  onOpenChange,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (creator: Creator) => void;
}) {
  const [nickname, setNickname] = useState("");
  const [followers, setFollowers] = useState("30000");
  const [avgLikes, setAvgLikes] = useState("1500");
  const [types, setTypes] = useState("探店");
  const [oral, setOral] = useState("50");
  const [duration, setDuration] = useState("40");
  const [hasQuote, setHasQuote] = useState(false);
  const [quoteAmount, setQuoteAmount] = useState("");
  const [canOrder, setCanOrder] = useState(false);
  const [tags, setTags] = useState("口播");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  function submit() {
    if (!nickname.trim()) {
      setFormError("先写昵称。");
      return;
    }
    const creator: Creator = {
      id: `pub-${Date.now()}`,
      externalId: "",
      nickname: nickname.trim(),
      followers: Number(followers) || 0,
      avgLikes: Number(avgLikes) || 0,
      accountTypes: types.split(/[,，、]/).map((item) => item.trim()).filter(Boolean),
      contentForm: "公开渠道手工录入",
      oralShare: oral.trim() === "" ? null : Number(oral) / 100,
      medianDurationSec: duration.trim() === "" ? null : Number(duration),
      maxDurationSec: duration.trim() === "" ? null : Number(duration),
      longformShare: null,
      imageTextOnly: false,
      audienceAge: "",
      audienceGender: "",
      audienceSpending: "",
      hasQuote,
      quoteAmount: quoteAmount.trim() === "" ? null : Number(quoteAmount),
      canOrder,
      styleTags: tags.split(/[,，、]/).map((item) => item.trim()).filter(Boolean),
      notes: notes.trim(),
      source: "public",
    };
    onAdd(creator);
    setNickname("");
    setNotes("");
    setFormError(null);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>添加公开渠道候选</DialogTitle>
          <DialogDescription>
            手工补一条站外看到的账号。核验状态会固定写成「{UNVERIFIED_LABEL}」，不能当成星图正式人选。
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="昵称">
            <Input value={nickname} onChange={(event) => setNickname(event.target.value)} />
          </Field>
          <Field label="粉丝量">
            <Input type="number" min={0} value={followers} onChange={(event) => setFollowers(event.target.value)} />
          </Field>
          <Field label="平均点赞">
            <Input type="number" min={0} value={avgLikes} onChange={(event) => setAvgLikes(event.target.value)} />
          </Field>
          <Field label="账号类型" hint="多个用顿号分开">
            <Input value={types} onChange={(event) => setTypes(event.target.value)} />
          </Field>
          <Field label="口播占比（%）">
            <Input type="number" min={0} max={100} value={oral} onChange={(event) => setOral(event.target.value)} />
          </Field>
          <Field label="最长视频（秒）">
            <Input type="number" min={0} value={duration} onChange={(event) => setDuration(event.target.value)} />
          </Field>
          <Field label="风格标签">
            <Input value={tags} onChange={(event) => setTags(event.target.value)} />
          </Field>
          <Field label="报价金额">
            <Input type="number" min={0} value={quoteAmount} onChange={(event) => setQuoteAmount(event.target.value)} disabled={!hasQuote} />
          </Field>
        </div>
        <div className="grid gap-2 text-sm">
          <label className="flex items-center gap-2">
            <Checkbox checked={hasQuote} onCheckedChange={(checked) => setHasQuote(checked)} />
            声称有报价（仍需回星图确认）
          </label>
          <label className="flex items-center gap-2">
            <Checkbox checked={canOrder} onCheckedChange={(checked) => setCanOrder(checked)} />
            声称可下单（仍需回星图确认）
          </label>
        </div>
        <Field label="备注">
          <Textarea value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="在哪看到的、为什么觉得像" />
        </Field>
        <VerifyBadge label={UNVERIFIED_LABEL} />
        {formError ? <p className="text-sm text-destructive">{formError}</p> : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>取消</Button>
          <Button type="button" onClick={submit}>加入达人池</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-muted/70 px-3 py-2">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 text-lg font-semibold">{value}</div>
    </div>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={active ? "rounded-full bg-foreground px-3 py-1 text-sm text-background" : "rounded-full bg-muted px-3 py-1 text-sm"}
    >
      {children}
    </button>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function reasonGroups(rows: ScoredCreator[]): { label: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const label = reasonBucket(row.rejectReasons[0] ?? "其他");
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return [...counts.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count);
}

function reasonBucket(reason: string): string {
  if (reason.includes("纯图文")) return "纯图文";
  if (reason.includes("口播占比")) return "口播占比不足";
  if (reason.includes("秒") || reason.includes("时长")) return "没有足够长的视频";
  if (reason.includes("平均点赞")) return "平均点赞不足";
  if (reason.includes("粉丝量")) return "粉丝量不在区间";
  if (reason.includes("账号类型")) return "内容方向不符";
  if (reason.includes("报价")) return "没有报价";
  if (reason.includes("下单")) return "不可直接下单";
  return "其他";
}

function numberOrNull(value: string): number | null {
  if (value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function toggleName(current: string[], name: string, apply: (next: string[]) => void) {
  apply(current.includes(name) ? current.filter((item) => item !== name) : [...current, name]);
}

function takeFile(event: ChangeEvent<HTMLInputElement>, apply: (file: File) => void) {
  const file = event.target.files?.[0];
  event.target.value = "";
  if (file) apply(file);
}
