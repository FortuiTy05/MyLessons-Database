// 首批数据：MISY262 试用包 R1-R7，7 模块 / 23 任务 / 101 任务点 / 36h
window.SEED = {
  "semester": "2026 秋季学期",
  "course": {
    "name": "MISY262",
    "code": "MISY262",
    "exam_date": "2026-12-22",
    "demand_level": "normal",
    "scope_note": "考试范围：全部学习过的内容；L01 按 C2 确认纳入期末范围"
  },
  "settings": {
    "daily_available_hours": 3,
    "term_start": "2026-12-10",
    "term_end": "2026-12-22",
    "note": "试用期以复习窗口 12-10 ~ 12-22 为时间边界；正式使用时把 term_start 改回学期开学日。daily_available_hours 按 C4 设为 3。"
  },
  "materials": [
    {
      "code": "L01",
      "title": "Introduction to the Course.pptx",
      "slides": 27,
      "kind": "slides",
      "note": "Quiz 1 范围外；按 C2 确认纳入期末范围；仅元数据，不上传文件本体"
    },
    {
      "code": "L02",
      "title": "Introduction to Business Analytics.pptx",
      "slides": 36,
      "kind": "slides"
    },
    {
      "code": "L03",
      "title": "Basics of R programming - Part 1.pptx",
      "slides": 32,
      "kind": "slides"
    },
    {
      "code": "L04",
      "title": "Basics of R programming - Part 2.pptx",
      "slides": 22,
      "kind": "slides"
    },
    {
      "code": "L05",
      "title": "Data, Datasets, and Datasets in R.pptx",
      "slides": 36,
      "kind": "slides"
    },
    {
      "code": "L06",
      "title": "Overview of Exploratory Data Analysis (EDA).pptx",
      "slides": 41,
      "kind": "slides"
    },
    {
      "code": "L07",
      "title": "EDA - Overview of Data Visualization using ggplot.pptx",
      "slides": 33,
      "kind": "slides"
    },
    {
      "code": "L08",
      "title": "Data Visualization using ggplot - Scatter Plot.pptx",
      "slides": 46,
      "kind": "slides"
    },
    {
      "code": "L09",
      "title": "Data Visualization using ggplot - Line Graph – Part 1.pptx",
      "slides": 22,
      "kind": "slides"
    },
    {
      "code": "L10",
      "title": "Data Visualization using ggplot - Line Graph – Part 2.pptx",
      "slides": 31,
      "kind": "slides"
    },
    {
      "code": "L11",
      "title": "Data Visualization using ggplot - Box and Violin plots.pptx",
      "slides": 37,
      "kind": "slides"
    },
    {
      "code": "L12",
      "title": "Data Visualization using ggplot - Histogram-1.pptx",
      "slides": 35,
      "kind": "slides"
    },
    {
      "code": "A00",
      "title": "In-Class Assignment - 00 - Questions.docx",
      "kind": "assignment",
      "note": "6 题，不计分，配合 L03"
    },
    {
      "code": "A01",
      "title": "In-Class Assignment - 01 - Questions.docx",
      "kind": "assignment",
      "note": "10 题，配合 L04"
    },
    {
      "code": "A04–A09",
      "title": "In-Class Assignment 04–09 说明表与 starter file",
      "kind": "assignment",
      "note": "用户确认后续作业文件已全部发送并标注（做作业记得使用）；本草案仅登记，未据其内容增补任务点；A09 另需 Lecture 14 Notes"
    },
    {
      "code": "CSV",
      "title": "Employees_Dataset.csv",
      "kind": "dataset",
      "note": "1000 行 × 8 列，配合 L06"
    },
    {
      "code": "CSV",
      "title": "Sales.csv",
      "kind": "dataset",
      "note": "24 行 × 3 列（Year / Month / Sales），配合 L10"
    },
    {
      "code": "DATA",
      "title": "iris / early_january_weather / weather",
      "kind": "dataset",
      "note": "课程内置数据集"
    },
    {
      "code": "GUIDE",
      "title": "quiz01-study-guide.html",
      "kind": "guide",
      "note": "第一周学案：L02–L06 + A00/A01 逐题解答"
    },
    {
      "code": "GUIDE",
      "title": "wk02-study-guide.html",
      "kind": "guide",
      "note": "第二周学案：L07–L12 + 作业对应表 + 自测题"
    }
  ],
  "requirements": [
    {
      "title": "R1 商业分析与数据基础（L01 / L02 / L05）",
      "tasks": [
        {
          "title": "分析工作流与分析问题",
          "due_date": "2026-12-13",
          "estimated_hours": 1.5,
          "points": [
            "背出分析工作流 6 步：Define → Collect → Prepare → Explore → Analyze and validate → Act and monitor",
            "区分三类分析问题（按表格口径）与 diagnosis 在链条中的位置",
            "记注标题 Four analytics questions 与表格只列三类不一致"
          ]
        },
        {
          "title": "业务算式与统计指标",
          "due_date": "2026-12-13",
          "estimated_hours": 1.5,
          "points": [
            "日贡献 = 订单数 ×（每单净收入 − 每单可变成本）：200×(20−8)=2400、280×(16−8)=2240",
            "类别占比 = 该类计数 ÷ 总计数：4/6=66.7%、2/6=33.3%",
            "二元变量均值 = 编码为 1 的个数 ÷ 总数：3/10=30%",
            "算术平均 = Σx ÷ n：(12.4+18.7+25.1)/3=18.73 分钟",
            "只记指标名称（均值/方差/标准差/变异系数/IQR/偏度/峰度），课件未给计算公式"
          ]
        },
        {
          "title": "变量类型与数据集",
          "due_date": "2026-12-13",
          "estimated_hours": 2,
          "points": [
            "区分 nominal / ordinal / binary / discrete / continuous；ordinal 有顺序但间距不等",
            "二元 0/1 指示变量的均值即比例",
            "数值变量必须带单位：1.25 公斤 = 1250 克",
            "Employees_Dataset.csv（1000×8）用 summary() / is.na() 自查输出",
            "数据来源分类页仅为图片、无可读文字，标注为材料缺口"
          ]
        },
        {
          "title": "课程环境与 GenAI 政策（L01）",
          "due_date": "2026-12-13",
          "estimated_hours": 1,
          "points": [
            "R = 发动机、RStudio = 方向盘与仪表盘；必须先装 R 再装 RStudio",
            "RStudio 四窗格：Script / Console / Environment / Graphical Output",
            "GenAI 评分三件事：Prompting / Auditing（用 # 注释逐行验证）/ Interpretation",
            "安装一律用默认设置、不改安装位置"
          ]
        }
      ]
    },
    {
      "title": "R2 R 语言基础（L03 / L04）",
      "tasks": [
        {
          "title": "对象类型与向量",
          "due_date": "2026-12-14",
          "estimated_hours": 2,
          "points": [
            "6 个基本类：Character / Numeric / Integer / Logical / Complex / Raw",
            "向量是一维数组、只能装一种类型，用 c() 创建",
            "class() 查类型；vector('numeric', length=1) 得到长度为 1、值为 0 的数值向量",
            "as.integer / as.character / as.numeric 做类型转换",
            "0:5 共 6 个整数；要 5 个用 1:5",
            "注释符号 #；赋值符号 <- 或 ="
          ]
        },
        {
          "title": "data frame 与 factor",
          "due_date": "2026-12-14",
          "estimated_hours": 2,
          "points": [
            "数据框四个性质：表格型、每列可不同 class、读入默认存为数据框、data.frame() 创建",
            "str() / ncol() / nrow() 的用法与返回形态",
            "df[2] 取列（仍是数据框）vs df[,2] 取值（向量）vs df[2,] 取行",
            "按列名取多列、$ 取列、[行,列] 取单元格；逗号前是行、逗号后是列",
            "factor 用于名义变量；名义变量不能求平均"
          ]
        },
        {
          "title": "R Notebook 作业流",
          "due_date": "2026-12-14",
          "estimated_hours": 1.5,
          "points": [
            "New R Notebook → 只保留上半部分、删除其余",
            "Insert Chunk 快捷键 Ctrl+Alt+I；代码写在代码块围栏之间",
            "三种 Run：块内 Run / Run Current Chunk / Ctrl+Shift+Enter",
            "Knit 会执行代码块并生成 HTML；Preview 不执行代码",
            "提交 .html：含代码块 + # 注释解释 + 代码下方输出；每人单独提交到 Canvas"
          ]
        },
        {
          "title": "第一周易混淆与材料不一致",
          "due_date": "2026-12-14",
          "estimated_hours": 1,
          "points": [
            "文字写 5 basic classes，下方实际列出 6 项",
            "#complex vector 注释与实际输出 9 −39 不符",
            "Four analytics questions 标题与表格三类不一致",
            "课件写 USArrest，R 中通常为 USArrests"
          ]
        }
      ]
    },
    {
      "title": "R3 EDA 概览（L06）",
      "tasks": [
        {
          "title": "EDA 四步与六种图",
          "due_date": "2026-12-16",
          "estimated_hours": 1.5,
          "points": [
            "EDA 四步：Loading → Visualization → Imputation → Statistical Analysis",
            "六种图的定义与适用场景（L06 只给定义，不给 ggplot2 代码）",
            "缺失值插补与 mice 包只出现名称，未讲任何方法",
            "统计指标公式课件缺失，不自行补充"
          ]
        },
        {
          "title": "Employees 数据集自查",
          "due_date": "2026-12-16",
          "estimated_hours": 1,
          "points": [
            "Bonus%：最小 1.01、最大 19.94、均值约 10.21、中位数 9.85",
            "Gender：Female 431、Male 424、空 145",
            "Senior Management：TRUE 468、FALSE 465、空 67",
            "Team 共 11 类，最多 Client Services 106、最少 Legal 88、空 43"
          ]
        }
      ]
    },
    {
      "title": "R4 ggplot2 图形语法（L07 / L08）",
      "tasks": [
        {
          "title": "DV 定义与图形组件",
          "due_date": "2026-12-16",
          "estimated_hours": 1.5,
          "points": [
            "DV 目标：识别 patterns / trends / outliers，提供快速通用的沟通方式",
            "graphics / plots / charts 三词在本课程互换使用",
            "图形组件：data / aesthetic mapping / geometric objects / coordinate system",
            "六种图清单；标题写 (1 of 7) 但实际只列 6 项"
          ]
        },
        {
          "title": "aes 内外、主题与标签",
          "due_date": "2026-12-17",
          "estimated_hours": 2,
          "points": [
            "aes() 内 = 映射到变量（自动生成图例）；aes() 外 = 固定值（无图例）",
            "8 个主题函数，theme_gray() 是默认值",
            "faceting / themes / scale 在模板中的位置；scale 函数从未展开",
            "geom_point 参数 shape / color / size；labs 的 x / y / title / subtitle / caption",
            "ggsave() 保存当前显示的图，扩展名决定格式"
          ]
        },
        {
          "title": "散点图 12 组操作复盘",
          "due_date": "2026-12-17",
          "estimated_hours": 1.5,
          "points": [
            "iris 业务场景：petal length / petal width / species，单位厘米",
            "按 Species 映射 color 与 shape 生成图例 vs 固定 shape=15、color=blue4",
            "p.27 用 shape=1,color=red；p.29 改成 shape=15,color=blue,size=2",
            "叠加顺序：data → aes → geom → labs → theme → ggsave"
          ]
        }
      ]
    },
    {
      "title": "R5 折线图与多组（L09 / L10）",
      "tasks": [
        {
          "title": "单线折线图",
          "due_date": "2026-12-18",
          "estimated_hours": 1.5,
          "points": [
            "x 轴变量必须有内在顺序（时间：小时 / 天 / 周 / 年）",
            "early_january_weather 来自 moderndive：EWR 2013 年 1 月前 15 天逐小时，华氏度",
            "linewidth 与 linetype 六种线型；labs + theme 改标签与外观",
            "p.17 把颜色改回 blue、主题改回 theme_grey()；课件边讲边改，没有最终版"
          ]
        },
        {
          "title": "多组折线与 Sales 数据",
          "due_date": "2026-12-18",
          "estimated_hours": 2,
          "points": [
            "setwd() 到 Sales.csv 所在目录；用 read.csv()（base R）读入",
            "Sales.csv：24 行 × 3 列，2021 与 2022 各 12 个月",
            "长格式必须写 group=Year，否则 24 个点连成一条线；group 本身不生成图例",
            "黑白打印靠 linetype；同时区分 color + linetype + shape 三重线索",
            "geom_line 与 geom_point 的 aes 各写各的；副标题 Yeard 是拼写错误"
          ]
        },
        {
          "title": "折线图自测 Q10–Q13",
          "due_date": "2026-12-18",
          "estimated_hours": 1,
          "points": [
            "Q10 折线图对 x 轴顺序性的要求及原因",
            "Q11 数据集来源、temp 单位与时间范围",
            "Q12 为什么必须写 group=Year",
            "Q13 黑白打印时该把哪个参数放进 aes 里"
          ]
        }
      ]
    },
    {
      "title": "R6 箱线图、提琴图、直方图与分面（L11 / L12）",
      "tasks": [
        {
          "title": "五数概括与分位数",
          "due_date": "2026-12-19",
          "estimated_hours": 2,
          "points": [
            "五数：minimum / maximum / median / Q1 / Q3；Q2 即中位数",
            "IQR = Q3 − Q1；Q1、Q3 分别是上下半数据的中位数",
            "手算 2,2,5,6,8,9,10 → Q1=2、Q2=6、Q3=9、IQR=7",
            "手算 2,10,6,5,9,4,7,2 → 先排序，Q1=3、Q2=5.5、Q3=8、IQR=5",
            "异常值课件写 1.5×quartile，通行口径是 1.5×IQR；均值需 stat_summary() 另加"
          ]
        },
        {
          "title": "箱线图与提琴图代码",
          "due_date": "2026-12-19",
          "estimated_hours": 1.5,
          "points": [
            "weather（nycflights13）：EWR / JFK / LGA 三机场逐小时观测",
            "x 用数值型 month 会只得到一个箱子并报两条警告",
            "改法 aes(x=factor(month), y=temp)；含 NA 的行被省略",
            "geom_boxplot / geom_violin / stat_summary(fun='mean') 的写法"
          ]
        },
        {
          "title": "直方图与分面",
          "due_date": "2026-12-19",
          "estimated_hours": 1.5,
          "points": [
            "bins 与 bin width 的区别；箱数越多越细、越少越粗",
            "手算 10 个数值：Bin Width=3 → 1/4/2/3；Bins=2 → 4/6",
            "geom_histogram 与 facet_wrap 在图层中的位置",
            "L12 p.34 要求下载 Lecture 14 Notes（材料未提供）"
          ]
        },
        {
          "title": "图形自测 Q14–Q17",
          "due_date": "2026-12-19",
          "estimated_hours": 1,
          "points": [
            "Q14 五个概括量，以及中位数与均值在图上的位置",
            "Q15 / Q16 两组分位数与 IQR 手算",
            "Q17 只出一个箱子并报两条警告的原因与改法"
          ]
        }
      ]
    },
    {
      "title": "R7 作业与实战复盘（A00–A09）",
      "tasks": [
        {
          "title": "A00 / A01 逐题复盘",
          "due_date": "2026-12-20",
          "estimated_hours": 2,
          "points": [
            "A00 六题（配合 L03，不计分）逐题对答案",
            "A01 十题（配合 L04：data frame / factor）逐题对答案",
            "Task 01 陷阱：most common data type 答 numeric；data frame 是最常用数据结构",
            "命名格式 YourFirstName_YourLastName – In-Class assignment 01；每人单独提交"
          ]
        },
        {
          "title": "A04–A09 作业复盘",
          "due_date": "2026-12-20",
          "estimated_hours": 2,
          "points": [
            "A04 ↔ L07 可视化总览说明表（L07 p.32）",
            "A05 ↔ L08 散点图说明表（p.45）；A06 ↔ L09 折线图 Part 1 + starter file（p.21）",
            "A07 ↔ L10 折线图 Part 2 + starter file + Sales 数据集（p.30）",
            "A08 ↔ L11 箱线图与提琴图 + starter file（p.36）",
            "A09 ↔ L12 直方图与分面 + starter file + Lecture 14 Notes（p.34，占 1%）"
          ]
        },
        {
          "title": "已知缺口与笔误清单",
          "due_date": "2026-12-21",
          "estimated_hours": 1.5,
          "points": [
            "quiz01 六个缺口：数据来源分类、统计公式、插补方法、作图代码、Quiz 形式、L01 空白页",
            "wk02 六个缺口：A04–A09 题目文档、L13/14 讲义、条形图代码、scale、setwd 路径、Sales 单位",
            "课件笔误：1 of 7 / Yeard / IQE / Violoin / USArrest",
            "异常值口径：课件字面 vs 通行 1.5×IQR",
            "条形图与堆叠条形图只考定义与变量结构，不考代码"
          ]
        }
      ]
    }
  ],
  "blocked_dates": [
    {
      "date": "2026-12-13",
      "note": "小组汇报补课 13:55-16:30"
    }
  ]
};
