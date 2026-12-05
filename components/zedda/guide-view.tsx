export function GuideView() {
  return (
    <div className="grid gap-4">
      <article className="rounded-xl bg-card p-5 ring-1 ring-foreground/10">
        <h2 className="text-base font-semibold">择达是做什么的</h2>
        <p className="mt-2 text-sm leading-7 text-muted-foreground">
          把一份达人池按你定的粉丝区间、大小号配比、均赞、内容方向、口播长视频、受众、报价和对标账号筛一遍，打分排序，再导出 Excel 或 CSV。规则都在配置里，改条件不用改代码。
        </p>
      </article>

      <article className="rounded-xl bg-card p-5 ring-1 ring-foreground/10">
        <h2 className="text-base font-semibold">数据从哪来</h2>
        <div className="mt-3 grid gap-3 text-sm leading-7">
          <p>正式入选只认巨量星图后台数据。请在星图里自行导出，再用「导入星图导出」放进来。导入后这些行标为「已核验（星图）」。</p>
          <p>择达不登录星图，不填写或保存任何账号密码，不绕过验证码，也不抓取需要登录的后台。没有官方导出或你自己上传的表，程序不会假装已经核过。</p>
          <p>
            公开页面上的检索做不到稳定、也做不到合规地自动完成，所以这里没有「一键搜抖音」。你可以手工添加公开渠道候选，或在表格的「数据来源」列写上公开渠道。这类行一律标注「未核验，需回星图二次确认」，名单性质是「风格候选，非确认人选」。不能把他们当成已经确认的正式人选。
          </p>
        </div>
      </article>

      <article className="rounded-xl bg-card p-5 ring-1 ring-foreground/10">
        <h2 className="text-base font-semibold">怎么导入星图表</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-7 text-muted-foreground">
          <li>在星图后台导出达人表，存成 .xlsx 或 CSV。旧版 .xls 请先另存为 .xlsx。</li>
          <li>表头不用逐字一致。昵称、达人昵称、粉丝数、粉丝量、均赞、平均点赞、垂类、内容类型、口播占比、平均时长、最长视频时长、是否有报价、报价金额、可直接下单、数据来源都可以识别。</li>
          <li>粉丝可以写 12.5万，口播占比可以写 35%、0.35 或 35，时长可以写 65、65秒 或 1分05秒。</li>
          <li>用「导入星图导出」时，没有来源列的行视为星图已核验。用「导入候选表」时，没有来源列的行视为未核验。</li>
          <li>Windows 里另存的 GBK CSV 也能读。导入会替换当前达人池。</li>
        </ol>
      </article>

      <article className="rounded-xl bg-card p-5 ring-1 ring-foreground/10">
        <h2 className="text-base font-semibold">规则存在哪</h2>
        <p className="mt-2 text-sm leading-7 text-muted-foreground">
          筛选页和规则表改的是同一份配置。点保存，或直接开始筛选，会写到本机 data/state.json。达人池也在这个文件里。下载规则表后，工作表分为条件、评分权重、内容类型、对标账号、优先级、意向和画像选项，改完再导入即可。
        </p>
      </article>

      <article className="rounded-xl bg-card p-5 ring-1 ring-foreground/10">
        <h2 className="text-base font-semibold">分数、档位和配比</h2>
        <div className="mt-3 grid gap-3 text-sm leading-7 text-muted-foreground">
          <p>硬性条件先过滤：粉丝区间、均赞、已选内容方向、口播长视频，以及你打开的「必须有报价 / 必须可下单」。过不了的人进「未通过」，并写明原因。</p>
          <p>剩下的人按权重打分。受众三项都空着、没选对标、或关掉「优先有报价」时，对应分数不参与，避免空条件把所有人打成一个样。画像只影响排序，不淘汰人。</p>
          <p>口播占比如果整列都没有，但内容描述里写了口播、时长也够，会暂时算通过，并在该行提示你回表核对。纯图文、或最长视频仍低于秒数门槛的，不会因为这句话被放进来。</p>
          <p>推荐人数按小号占比取人。占比先换成整数人数（四舍五入）。某一档不够时，用另一档分数更高的人补位，配比说明会写「配比未完全达成」以及还差多少人。名单本身仍按得分排序。</p>
          <p>优先级档位和意向等级都在规则表里，按得分和报价条件下的第一条命中。默认 85 分以上是 P1 优先。</p>
        </div>
      </article>

      <article className="rounded-xl bg-card p-5 ring-1 ring-foreground/10">
        <h2 className="text-base font-semibold">示例池里有什么</h2>
        <p className="mt-2 text-sm leading-7 text-muted-foreground">
          示例按默认条件准备：粉丝大约 5 千到 80 万，均赞至少 1000，方向含情侣双人、探店、约会vlog、口播测评，口播占比至少 30%，要有达到 20 秒的视频，小号（粉丝不超过 10 万）占推荐人数的 60%。池子里故意放了纯短视频、纯图文、均赞不够、方向不符，以及两条公开渠道数据，方便直接看到淘汰原因和未核验标签。
        </p>
      </article>
    </div>
  );
}
