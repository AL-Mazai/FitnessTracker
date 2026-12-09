# FitnessTracker 数据库设计

## 存储约定

- 使用 `expo-sqlite` 管理设备上的 `fitness-tracker.db`。数据库是已保存记录和用户设置的数据来源。
- 除单例用户资料和以日期作为主键的表外，主键使用 `TEXT`。用户创建的记录使用 UUID，内置词条使用随 App 发布的稳定 ID。
- `local_date TEXT` 使用本地日历日期 `YYYY-MM-DD`。输入时校验格式及日期有效性，查询按日期字符串比较，范围的起止日期均包含在结果中。
- 时间点使用 Unix 毫秒 `INTEGER`。训练保存开始和结束时间点、记录时的本地日期和时区，按开始所在的本地日期归档。获得训练总时长时使用时间点差值，跨午夜训练整体计入开始日。设备更换时区后，原有记录继续用已保存的本地日期查询。用户主动更改记录日期或训练开始时间时，使用编辑表单选定的日期和时区生成新日期键。
- 能量用 kcal、营养素和食物重量用 g、饮水用 ml、体重和负重用 kg、围度用 cm。需要小数的量使用 `REAL`，训练时长以秒存为 `INTEGER`。写入前校验数值有限且符合业务范围，汇总沿用存储精度，显示时再舍入。
- 下文 `?` 表示允许为 `NULL`。适用时加 `NOT NULL`、`CHECK`、`UNIQUE` 和外键。布尔量用 `INTEGER` 并约束为 0 或 1。

## 表结构

```mermaid
erDiagram
    foods o|--o{ meal_records : 食物来源
    exercises o|--o{ workout_exercises : 动作来源
    workout_sessions ||--o{ workout_exercises : 包含
    workout_exercises ||--o{ exercise_sets : 包含
```

饮食、饮水、训练、身体测量与每日快照通过 `local_date` 查询。数据库按单人使用设计，用户资料为单例。

### `user_profile` 用户资料和当前目标

| 字段 | SQLite 类型 | 用途与约束 |
| --- | --- | --- |
| `id` | INTEGER | 主键，固定为 1 |
| `birth_date` | TEXT? | 本地出生日期，用于估算当日年龄 |
| `height_cm` | REAL? | 身高，大于 0 |
| `bmr_sex` | TEXT? | 用户为基础代谢公式选择的参数，`female` 或 `male` |
| `kcal_goal`、`protein_g_goal`、`carb_g_goal`、`fat_g_goal` | REAL? | 每日能量和营养目标，设置时大于 0 |
| `fiber_g_goal` | REAL? | 每日膳食纤维目标，可设为 0.01 至 10000 g，留空代表未设置 |
| `water_ml_goal` | INTEGER? | 每日饮水目标，设置时大于 0 |
| `updated_at_ms` | INTEGER | 最近修改时间 |

体重和围度来自 `body_records`，首页按项目读取本地今天及以前最近的非空值。最近体重用于新训练的 MET 估算。

### `foods` 食物库

| 字段 | SQLite 类型 | 用途与约束 |
| --- | --- | --- |
| `id` | TEXT | 主键 |
| `name` | TEXT | 食物名称，可注明生熟和可食部 |
| `kcal_per_100g`、`protein_g_per_100g`、`carb_g_per_100g`、`fat_g_per_100g` | REAL | 每 100 g 数据，均大于或等于 0 |
| `fiber_g_per_100g` | REAL? | 每 100 g 膳食纤维（0–100 g），未标注时为空 |
| `source_type` | TEXT | 活跃食物库仅使用 `custom` |
| `source_ref`、`is_favorite` | TEXT? / INTEGER | 旧版兼容字段 |
| `is_archived` | INTEGER | 归档标志，默认 0 |
| `created_at_ms`、`updated_at_ms` | INTEGER | 创建和最近修改时间 |

自定义条目保存用户输入的每 100 g 数据。选择食物时可按名称搜索、新增和编辑。旧版预置行在 v4 迁移中删除，关联饮食保留名称、营养快照和食用量。

### `meal_records` 按餐次的食物记录

| 字段 | SQLite 类型 | 用途与约束 |
| --- | --- | --- |
| `id` | TEXT | 主键 |
| `local_date` | TEXT | 用餐日期 |
| `meal_type` | TEXT | `breakfast`、`lunch`、`dinner`、`snack` |
| `food_id` | TEXT? | 外键 `foods.id`，删除库条目时 `SET NULL` |
| `food_name_snapshot` | TEXT | 记录时的食物名称 |
| `kcal_per_100g_snapshot`、`protein_g_per_100g_snapshot`、`carb_g_per_100g_snapshot`、`fat_g_per_100g_snapshot` | REAL | 记录时的每 100 g 快照，均大于或等于 0 |
| `fiber_g_per_100g_snapshot` | REAL? | 记录时每 100 g 的膳食纤维，未标注时为空 |
| `portion_g` | REAL | 实际食用重量，大于 0 |
| `kcal`、`protein_g`、`carb_g`、`fat_g` | REAL | 按食用重量得到的摄入快照，均大于或等于 0 |
| `fiber_g` | REAL? | 按食用重量得到的膳食纤维摄入快照，未标注时为空 |
| `created_at_ms`、`updated_at_ms` | INTEGER | 创建和最近修改时间 |

新增记录时，以所选食物的每 100 g 值乘以 `portion_g / 100`。编辑重量时沿用记录中的营养快照。用户改选食物时更新该记录的食物和营养快照。历史详情、首页及统计使用已保存的实际摄入量。当日有任一食物未标注膳食纤维时，纤维日总量留空。

### `water_records` 饮水记录

| 字段 | SQLite 类型 | 用途与约束 |
| --- | --- | --- |
| `id` | TEXT | 主键 |
| `local_date` | TEXT | 饮水日期 |
| `volume_ml` | INTEGER | 饮水量，大于 0 |
| `created_at_ms`、`updated_at_ms` | INTEGER | 创建和最近修改时间 |

同一天可以保存多条饮水记录，历史记录和目标继续保存在 SQLite。0.1.8 起首页和每日目标页移除饮水入口与设置。

### `exercises` 动作库

| 字段 | SQLite 类型 | 用途与约束 |
| --- | --- | --- |
| `id` | TEXT | 主键 |
| `name` | TEXT | 动作名称 |
| `category` | TEXT | `chest`、`back`、`shoulders`、`arms`、`legs`、`core`、`cardio` |
| `source_type` | TEXT | `builtin` 或 `custom` |
| `is_archived` | INTEGER | 归档标志，默认 0 |
| `created_at_ms`、`updated_at_ms` | INTEGER | 创建和最近修改时间 |

训练保存时写入 MET 参考值、来源和估算规则版本。[2024 Adult Compendium of Physical Activities](https://pacompendium.com/)

### `workout_sessions` 整次训练

| 字段 | SQLite 类型 | 用途与约束 |
| --- | --- | --- |
| `id` | TEXT | 主键 |
| `local_date` | TEXT | 当次训练归档的本地日期 |
| `time_zone` | TEXT | 记录所用时区标识 |
| `start_at_ms`、`end_at_ms` | INTEGER | 旧记录保存录入的起止时间。新版保存用于排序和兼容的起止值，界面展示录入的总时长 |
| `duration_s` | INTEGER | 整次训练时长，大于 0 |
| `activity` | TEXT | `strength`、`walk`、`run` 或 `cycle` |
| `intensity` | TEXT | `low`、`moderate`、`high` |
| `speed_kmh` | REAL? | 有氧速度，填写时大于 0 |
| `met_snapshot` | REAL | 选用的 MET，大于 0 |
| `met_source_snapshot` | TEXT | MET 表版本及参考条目标识 |
| `estimated_weight_kg` | REAL? | 估算时的用户体重，存在时大于 0 |
| `estimated_gross_kcal`、`estimated_net_kcal` | REAL? | 运动总消耗估算及计入全天消耗的净增量，可估算时同时保存 |
| `estimation_version` | INTEGER | 计算规则版本 |
| `plan_name_snapshot` | TEXT? | 保存当次训练时使用的计划名称 |
| `created_at_ms`、`updated_at_ms` | INTEGER | 创建和最近修改时间 |

规则版本 2 采用力量训练 3.5 MET、快走 3.8 MET、跑步 7.5 MET、骑行 7 MET、休闲游泳 6 MET。其他自定义有氧按步行参考值 3.8 MET 处理。混合训练按不同类型等分总时长，重复同类动作对占时比例不产生影响。力量组次独立保存。旧规则版本 1 继续使用原活动类型、速度或强度，历史估算快照随记录保留。

新建训练使用保存时的当前体重。编辑时长或影响 MET 的动作时重新估算，优先使用原记录的体重快照。原本缺少体重时，可补齐资料后编辑并重新保存指定训练。

### `workout_plans` 可复用训练计划

| 字段 | SQLite 类型 | 用途与约束 |
| --- | --- | --- |
| `id` | TEXT | 主键 |
| `name` | TEXT | 用户命名，去除两端空白后为 1 至 60 个字符 |
| `duration_minutes` | INTEGER | 包含组间休息的预计分钟 |
| `exercises_json` | TEXT | 有序非空动作数组，含动作名称、分类、库 ID、可选时长及独立组次。保存和读取均校验 |
| `created_at_ms`、`updated_at_ms` | INTEGER | 创建和最近修改时间 |

计划动作只随整套计划读取和更新。选用计划后，正式训练将名称和动作组次复制到现有训练表。计划与会话独立保存，两者之间没有级联删除关系。

### `workout_exercises` 训练中的动作

| 字段 | SQLite 类型 | 用途与约束 |
| --- | --- | --- |
| `id` | TEXT | 主键 |
| `session_id` | TEXT | 外键 `workout_sessions.id`，`ON DELETE CASCADE` |
| `exercise_id` | TEXT? | 外键 `exercises.id`，删除库条目时 `SET NULL` |
| `name_snapshot`、`category_snapshot` | TEXT | 保存时的名称和部位，部位使用动作库的枚举 |
| `position` | INTEGER | 会话内排序，从 1 开始，`UNIQUE(session_id, position)` |
| `duration_s` | INTEGER? | 可选的动作时长，填写时大于 0 |

### `exercise_sets` 按组训练记录

| 字段 | SQLite 类型 | 用途与约束 |
| --- | --- | --- |
| `id` | TEXT | 主键 |
| `workout_exercise_id` | TEXT | 外键 `workout_exercises.id`，`ON DELETE CASCADE` |
| `set_number` | INTEGER | 从 1 开始，`UNIQUE(workout_exercise_id, set_number)` |
| `weight_kg` | REAL | 当组训练负重，大于或等于 0，可记录无外加负重 |
| `reps` | INTEGER | 当组实际次数，大于 0 |

有氧动作可以只记录时长。力量动作的组数取实际保存的组记录条数，每组独立保存重量和次数。

### `body_records` 身体测量历史

| 字段 | SQLite 类型 | 用途与约束 |
| --- | --- | --- |
| `id` | TEXT | 主键 |
| `local_date` | TEXT | 测量日期，`UNIQUE` |
| `weight_kg` | REAL? | 体重，大于 0 且不超过 500 kg |
| `chest_cm`、`waist_cm` | REAL? | 胸围和腰围，大于 0 且不超过 500 cm |
| `arm_cm` | REAL? | 臂围，大于 0 且不超过 200 cm |
| `created_at_ms`、`updated_at_ms` | INTEGER | 创建和最近修改时间 |

每个本地日期最多一条，至少填写一项。同日补录只更新填写的项目，编辑可清空单项。新增、修改或删除身体记录在同一事务内刷新当前日基线。历史日的基线和已有训练估算继续使用各自保存的快照。

### `daily_energy_contexts` 每日目标和基础活动估算快照

| 字段 | SQLite 类型 | 用途与约束 |
| --- | --- | --- |
| `local_date` | TEXT | 主键 |
| `kcal_goal`、`protein_g_goal`、`carb_g_goal`、`fat_g_goal` | REAL? | 当日目标，存在时大于 0 |
| `fiber_g_goal` | REAL? | 当日膳食纤维目标快照，范围与当前目标一致 |
| `water_ml_goal` | INTEGER? | 当日饮水目标，存在时大于 0 |
| `baseline_kcal` | REAL? | 当日基础代谢及日常活动估算 |
| `baseline_weight_kg` | REAL? | 用于基础代谢估算的体重 |
| `baseline_formula_version` | INTEGER? | 基础代谢及活动系数算法版本 |
| `updated_at_ms` | INTEGER | 最近修改时间 |

当前日期可由已保存的资料计算目标和基础活动消耗。当天首次保存饮食、饮水、训练或体重时，随记录写入当日快照。当天修改目标、资料或录入体重时更新当天快照。历史日期读取已保存快照，缺项显示待设置或无法估算。向历史日期补录记录可使用已有历史快照，补录操作保留该日原有目标和基础活动口径。

## 能量估算与汇总

对有体重、时长和 MET 的训练，为同一训练时长保存两个估算值。

```text
运动总消耗估算 = MET × 3.5 × 体重 kg / 200 × 时长分钟
运动净增量估算 = max(MET − 1, 0) × 3.5 × 体重 kg / 200 × 时长分钟
全天总消耗估算 = 基础活动消耗估算 + 当日各训练的运动净增量之和
热量差 = 已记录饮食热量 − 全天总消耗估算
```

基础活动消耗采用 Mifflin–St Jeor 成人基础代谢估算乘以 1.2 的低活动基准。按所选本地日期与出生日期计算周岁，公式为 `10 × 体重 kg + 6.25 × 身高 cm − 5 × 年龄 + 调整项`，其中 `male` 取 5，`female` 取 −161。训练展示运动总消耗，全天收支使用高于静息的净增量。基础资料缺失、年龄不足 18 岁或当天有训练缺少估算时，全天总消耗和热量差显示待估算。当天尚无饮食记录时热量差显示空状态，避免把未录入的膳食当成零摄入。热量差为正表示盈余，为负表示缺口。[Mifflin–St Jeor 方程](https://doi.org/10.1093/ajcn/51.2.241)

热量统计复用首页收支公式。当天基线从当前身体资料计算，历史日使用当日基线快照。无训练日运动净消耗记为零，已有训练但估算缺失时当天热量差留空。热量缺口列表查询截至今天的全部饮食记录日期，独立于趋势图日期范围，按每日、周一至周日或自然月分页展示。周和月汇总对可估算的每日差额先求和再显示缺口或盈余，以完整自然周期天数为分母，并标记当前未结束的周期。

统计查询以 `local_date` 分组，范围含首尾。饮食趋势累加膳食记录的营养快照。运动趋势累加训练记录的总消耗估值。当日任一训练缺少估值时，整日消耗标为「待估算」，训练次数仍正常统计。无饮食或训练记录的日期在各自趋势中留空。每周从本地周一开始按训练会话计数，仅纳入所选范围中的训练。每个部位在同一会话计一次。身体曲线只绘制对应指标的实际测量点。

## 索引和删除规则

| 索引或唯一键 | 服务的查询 |
| --- | --- |
| `meal_records(local_date, meal_type, created_at_ms)` | 按日分餐和日期范围汇总 |
| `water_records(local_date)` | 按日汇总饮水 |
| `workout_sessions(local_date, start_at_ms)` | 按日查训练和历史范围统计 |
| `workout_exercises UNIQUE(session_id, position)` | 按会话加载动作 |
| `exercise_sets UNIQUE(workout_exercise_id, set_number)` | 按动作顺序加载各组 |
| `body_records UNIQUE(local_date)` | 身体趋势和各指标最近一次测量 |
| `daily_energy_contexts PRIMARY KEY(local_date)` | 按日读取快照 |

- 食物和动作库优先归档。归档项目从日常选择列表隐藏，历史详情继续读取已保存快照。需要硬删除库条目时，由外键将历史记录的来源链接置空。
- 用户删除某条饮食、饮水或身体记录时，只删除选中记录。删除动作或整次训练时，仅级联删除该训练范围内的下级记录。
- 训练新增、编辑和删除以一次事务提交会话、动作、组次和相关快照。没有完整提交的事务由 SQLite 回滚。使用参数绑定维护查询安全与输入一致性。

## 初始化、迁移和验证

1. 由单一数据库入口打开连接，并在执行事务前启用 `PRAGMA foreign_keys = ON`。数据库准备完成后再开放数据读写。
2. 读取 `PRAGMA user_version`，按顺序执行当前版本到目标版本的迁移。DDL、数据转换和版本号更新在同一事务内提交。版本 1 创建资料、食物、膳食、饮水和每日快照表。版本 2 添加动作库、训练会话、训练动作、组次和体重表。版本 3 增加膳食纤维字段，按 USDA FoodData Central 的内置食物 ID 和原始食用重量补充历史纤维快照。自定义食物和来源缺失的记录保留未知值。原有热量及三项营养快照保留。
3. 版本 4 将体重历史复制到 `body_records`，保留 ID、日期及时间戳，新围度字段留空。删除预置食物时外键置空历史来源链接，保留饮食快照和自定义食物。新库的食物表为空，动作库继续使用稳定 ID 的内置种子。
4. 版本 5 新增训练计划表、训练名称快照以及跑步和游泳库条目。已有同名有氧动作保留原 ID，已有训练记录的计划名称为空。
5. 版本 6 为 `user_profile` 和 `daily_energy_contexts` 增加可空的纤维目标字段。旧目标、历史饮食及估算快照保留，已有日期的纤维目标留空。
6. 迁移 SQL 使用旧版数据库样本验证，检查迁移后记录数量、营养和估算快照、外键完整性及错误回滚。数据库打开或迁移失败时向页面返回可重试错误，保留现有数据库以支持恢复。
7. 测试覆盖新库和重复打开、旧库升级、食物快照、训练事务回滚、跨时区归档、估算快照和计划重复使用。
