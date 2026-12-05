"use client";

import { useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { WEIGHT_LABELS } from "@/lib/defaults";
import type { AppConfig, ContentTypeOption, IntentRule, PriorityTier, ReferenceAccount, ScoringWeights } from "@/lib/types";
import { Field } from "./bits";

export function RulesView({
  config,
  busy,
  onChange,
  onSave,
  onReset,
  onImport,
  onDownload,
}: {
  config: AppConfig;
  busy: boolean;
  onChange: (next: AppConfig) => void;
  onSave: () => void;
  onReset: () => void;
  onImport: (file: File) => void;
  onDownload: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <div className="grid gap-4">
      <section className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-base font-semibold">规则表</h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
              这里的阈值、词表、权重、档位和对标账号都会参与下一次筛选。也可以下载成 Excel 改完再导入，效果和在这里改是一样的。
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={onSave} disabled={busy}>保存规则</Button>
            <Button type="button" variant="outline" onClick={onDownload} disabled={busy}>下载规则表</Button>
            <Button type="button" variant="outline" onClick={() => fileRef.current?.click()} disabled={busy}>导入规则表</Button>
            <Button type="button" variant="ghost" onClick={onReset} disabled={busy}>恢复默认</Button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.csv,.txt"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) onImport(file);
            }}
          />
        </div>
      </section>

      <EditorCard title="硬性条件" description="和「筛选」页是同一份条件。">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <NumberField label="粉丝下限" value={config.followerMin} empty onChange={(followerMin) => onChange({ ...config, followerMin })} />
          <NumberField label="粉丝上限" value={config.followerMax} empty onChange={(followerMax) => onChange({ ...config, followerMax })} />
          <NumberField label="小号粉丝上限" value={config.smallAccountThreshold} onChange={(smallAccountThreshold) => onChange({ ...config, smallAccountThreshold: smallAccountThreshold ?? 0 })} />
          <NumberField label="小号目标占比 %" value={Math.round(config.smallAccountRatio * 1000) / 10} onChange={(value) => onChange({ ...config, smallAccountRatio: (value ?? 0) / 100 })} />
          <NumberField label="推荐人数" value={config.targetCount} onChange={(targetCount) => onChange({ ...config, targetCount: targetCount ?? 1 })} />
          <NumberField label="平均点赞下限" value={config.avgLikesMin} empty onChange={(avgLikesMin) => onChange({ ...config, avgLikesMin })} />
          <NumberField label="长视频秒数门槛" value={config.longformCutoffSec} onChange={(longformCutoffSec) => onChange({ ...config, longformCutoffSec: longformCutoffSec ?? 20 })} />
          <NumberField label="口播占比下限 %" value={Math.round(config.minOralShare * 1000) / 10} onChange={(value) => onChange({ ...config, minOralShare: (value ?? 0) / 100 })} />
        </div>
      </EditorCard>

      <EditorCard title="评分权重" description="某一项权重为 0，或这项条件没填，它就不参与总分。总分按有效权重归一。">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>维度</TableHead>
                <TableHead>权重</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(Object.keys(WEIGHT_LABELS) as (keyof ScoringWeights)[]).map((key) => (
                <TableRow key={key}>
                  <TableCell>{WEIGHT_LABELS[key]}</TableCell>
                  <TableCell>
                    <Input
                      type="number"
                      min={0}
                      className="w-28"
                      value={config.weights[key]}
                      onChange={(event) => onChange({ ...config, weights: { ...config.weights, [key]: Number(event.target.value) } })}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </EditorCard>

      <EditorCard title="内容类型词表" description="启用后才会出现在筛选页的多选里。">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>类型</TableHead>
                <TableHead>启用</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {config.contentTypes.map((item, index) => (
                <TableRow key={`${item.name}-${index}`}>
                  <TableCell>
                    <Input
                      value={item.name}
                      onChange={(event) => renameType(config, index, event.target.value, onChange)}
                    />
                  </TableCell>
                  <TableCell>
                    <Checkbox
                      checked={item.enabled}
                      onCheckedChange={(checked) => updateType(config, index, { ...item, enabled: checked }, onChange)}
                    />
                  </TableCell>
                  <TableCell>
                    <Button type="button" variant="ghost" size="xs" onClick={() => removeType(config, index, onChange)}>删除</Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <AddRow placeholder="新的内容方向" onAdd={(name) => onChange({ ...config, contentTypes: [...config.contentTypes, { name, enabled: true }] })} />
      </EditorCard>

      <EditorCard title="优先级档位" description="按得分从高到低命中第一条。例如 85 分以上是 P1。">
        <TierTable
          rows={config.priorityTiers}
          onChange={(priorityTiers) => onChange({ ...config, priorityTiers })}
        />
      </EditorCard>

      <EditorCard title="意向等级" description="按最低分和是否要求报价、可下单，命中第一条。">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>最低分</TableHead>
                <TableHead>需要报价</TableHead>
                <TableHead>需要可下单</TableHead>
                <TableHead>意向等级</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {config.intentRules.map((rule, index) => (
                <TableRow key={`${rule.label}-${index}`}>
                  <TableCell>
                    <Input type="number" className="w-24" value={rule.minScore} onChange={(event) => updateIntent(config, index, { ...rule, minScore: Number(event.target.value) }, onChange)} />
                  </TableCell>
                  <TableCell>
                    <Checkbox checked={rule.requireQuote} onCheckedChange={(checked) => updateIntent(config, index, { ...rule, requireQuote: checked }, onChange)} />
                  </TableCell>
                  <TableCell>
                    <Checkbox checked={rule.requireCanOrder} onCheckedChange={(checked) => updateIntent(config, index, { ...rule, requireCanOrder: checked }, onChange)} />
                  </TableCell>
                  <TableCell>
                    <Input value={rule.label} onChange={(event) => updateIntent(config, index, { ...rule, label: event.target.value }, onChange)} />
                  </TableCell>
                  <TableCell>
                    <Button type="button" variant="ghost" size="xs" onClick={() => onChange({ ...config, intentRules: config.intentRules.filter((_, item) => item !== index) })}>删除</Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onChange({ ...config, intentRules: [...config.intentRules, { minScore: 0, requireQuote: false, requireCanOrder: false, label: "新等级" }] })}
        >
          加一条意向规则
        </Button>
      </EditorCard>

      <EditorCard title="对标账号" description="风格分取和已启用对标里最像的一个。标签用顿号或逗号分开。">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>启用</TableHead>
                <TableHead>昵称</TableHead>
                <TableHead>账号类型</TableHead>
                <TableHead>风格标签</TableHead>
                <TableHead>备注</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {config.references.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>
                    <Checkbox
                      checked={config.selectedReferenceIds.includes(item.id)}
                      onCheckedChange={(checked) => {
                        const selectedReferenceIds = checked
                          ? [...config.selectedReferenceIds, item.id]
                          : config.selectedReferenceIds.filter((id) => id !== item.id);
                        onChange({ ...config, selectedReferenceIds });
                      }}
                    />
                  </TableCell>
                  <TableCell><Input value={item.nickname} onChange={(event) => updateRef(config, item.id, { nickname: event.target.value }, onChange)} /></TableCell>
                  <TableCell><Input value={item.accountTypes.join("、")} onChange={(event) => updateRef(config, item.id, { accountTypes: split(event.target.value) }, onChange)} /></TableCell>
                  <TableCell><Input value={item.styleTags.join("、")} onChange={(event) => updateRef(config, item.id, { styleTags: split(event.target.value) }, onChange)} /></TableCell>
                  <TableCell><Input value={item.notes} onChange={(event) => updateRef(config, item.id, { notes: event.target.value }, onChange)} /></TableCell>
                  <TableCell>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => onChange({
                        ...config,
                        references: config.references.filter((ref) => ref.id !== item.id),
                        selectedReferenceIds: config.selectedReferenceIds.filter((id) => id !== item.id),
                      })}
                    >
                      删除
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            const id = `r${Date.now()}`;
            const reference: ReferenceAccount = { id, nickname: "新对标", accountTypes: [], styleTags: [], notes: "" };
            onChange({ ...config, references: [...config.references, reference], selectedReferenceIds: [...config.selectedReferenceIds, id] });
          }}
        >
          加一个对标
        </Button>
      </EditorCard>

      <EditorCard title="画像选项" description="筛选页下拉框里的可选项。用顿号分开，离开输入框后生效。">
        <div className="grid gap-3">
          <ListField label="年龄" value={config.ageOptions} onCommit={(ageOptions) => onChange({ ...config, ageOptions })} />
          <ListField label="性别" value={config.genderOptions} onCommit={(genderOptions) => onChange({ ...config, genderOptions })} />
          <ListField label="消费倾向" value={config.spendingOptions} onCommit={(spendingOptions) => onChange({ ...config, spendingOptions })} />
        </div>
      </EditorCard>
    </div>
  );
}

function EditorCard({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
      <h3 className="text-sm font-semibold">{title}</h3>
      <p className="mt-1 mb-3 text-sm text-muted-foreground">{description}</p>
      <div className="grid gap-3">{children}</div>
    </section>
  );
}

function NumberField({
  label,
  value,
  empty,
  onChange,
}: {
  label: string;
  value: number | null;
  empty?: boolean;
  onChange: (value: number | null) => void;
}) {
  return (
    <Field label={label}>
      <Input
        type="number"
        value={value ?? ""}
        onChange={(event) => {
          if (event.target.value.trim() === "") onChange(empty ? null : 0);
          else onChange(Number(event.target.value));
        }}
      />
    </Field>
  );
}

function AddRow({ placeholder, onAdd }: { placeholder: string; onAdd: (name: string) => void }) {
  const [name, setName] = useState("");
  return (
    <div className="flex gap-2">
      <Input value={name} placeholder={placeholder} onChange={(event) => setName(event.target.value)} />
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          if (!name.trim()) return;
          onAdd(name.trim());
          setName("");
        }}
      >
        添加
      </Button>
    </div>
  );
}

function TierTable({ rows, onChange }: { rows: PriorityTier[]; onChange: (rows: PriorityTier[]) => void }) {
  return (
    <>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>最低分</TableHead>
              <TableHead>档位</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row, index) => (
              <TableRow key={`${row.label}-${index}`}>
                <TableCell>
                  <Input type="number" className="w-24" value={row.minScore} onChange={(event) => replace(rows, index, { ...row, minScore: Number(event.target.value) }, onChange)} />
                </TableCell>
                <TableCell>
                  <Input value={row.label} onChange={(event) => replace(rows, index, { ...row, label: event.target.value }, onChange)} />
                </TableCell>
                <TableCell>
                  <Button type="button" variant="ghost" size="xs" onClick={() => onChange(rows.filter((_, item) => item !== index))}>删除</Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Button type="button" variant="outline" size="sm" onClick={() => onChange([...rows, { minScore: 0, label: "新档位" }])}>
        加一档
      </Button>
    </>
  );
}

function ListField({ label, value, onCommit }: { label: string; value: string[]; onCommit: (next: string[]) => void }) {
  return <ListFieldInput key={value.join("、")} label={label} initial={value.join("、")} onCommit={onCommit} />;
}

function ListFieldInput({ label, initial, onCommit }: { label: string; initial: string; onCommit: (next: string[]) => void }) {
  const [text, setText] = useState(initial);
  return (
    <Field label={label}>
      <Input
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={() => onCommit(split(text))}
      />
    </Field>
  );
}

function renameType(config: AppConfig, index: number, name: string, onChange: (next: AppConfig) => void) {
  const previous = config.contentTypes[index]?.name;
  const contentTypes = config.contentTypes.map((item, itemIndex) => (itemIndex === index ? { ...item, name } : item));
  const selectedContentTypes = config.selectedContentTypes.map((item) => (item === previous ? name : item));
  onChange({ ...config, contentTypes, selectedContentTypes });
}

function updateType(config: AppConfig, index: number, next: ContentTypeOption, onChange: (config: AppConfig) => void) {
  const contentTypes = config.contentTypes.map((item, itemIndex) => (itemIndex === index ? next : item));
  const selectedContentTypes = next.enabled ? config.selectedContentTypes : config.selectedContentTypes.filter((item) => item !== next.name);
  onChange({ ...config, contentTypes, selectedContentTypes });
}

function removeType(config: AppConfig, index: number, onChange: (config: AppConfig) => void) {
  const removed = config.contentTypes[index]?.name;
  onChange({
    ...config,
    contentTypes: config.contentTypes.filter((_, item) => item !== index),
    selectedContentTypes: config.selectedContentTypes.filter((item) => item !== removed),
  });
}

function updateIntent(config: AppConfig, index: number, rule: IntentRule, onChange: (config: AppConfig) => void) {
  onChange({ ...config, intentRules: config.intentRules.map((item, itemIndex) => (itemIndex === index ? rule : item)) });
}

function updateRef(config: AppConfig, id: string, patch: Partial<ReferenceAccount>, onChange: (config: AppConfig) => void) {
  onChange({
    ...config,
    references: config.references.map((item) => (item.id === id ? { ...item, ...patch } : item)),
  });
}

function replace<T>(rows: T[], index: number, next: T, onChange: (rows: T[]) => void) {
  onChange(rows.map((item, itemIndex) => (itemIndex === index ? next : item)));
}

function split(value: string): string[] {
  return value.split(/[,，、]/).map((item) => item.trim()).filter(Boolean);
}
