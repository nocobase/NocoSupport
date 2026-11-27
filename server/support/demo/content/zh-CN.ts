import type { DemoContent } from './types.js';
import { multilingualTickets } from './multilingual.js';

// The demo dataset in Simplified Chinese. The vendor is NocoBase: an open-source platform for developing and running
// business systems with AI, sold as the free Core and Community edition and the one-time Professional and Enterprise
// editions (with Studio, the governance platform for Agent teams), each with a year of upgrades and technical support.
// Its support team, one supervisor and two agents, serves fifteen companies that build on it: manufacturers, a medical
// device maker, logistics, retail, education, leasing, energy, construction, health, hotels, a Community user on
// trial, an implementation partner and a channel partner.
//
// The story, for the support agents to be tried against:
// - About six weeks of history: tickets done one to six weeks ago, most companies with a ticket or two a week.
// - A spike: the manufacturer opening its third plant with Studio has six tickets this week against one a week before;
//   every other company keeps to what its earlier weeks make usual.
// - One fault from three customers in their own words: scheduled workflows firing twice since the same Core release,
//   with an open R&D task linked to one of them, so grouping can propose linking the others.
// - How-to questions the official documentation answers (backup and restore, rolling back an upgrade, field
//   permissions, an external MySQL source), kept as an external document source, and one nothing answers (connecting
//   a Kingdee ERP), which makes a knowledge gap.
// - Requests only an approval grants, waiting: a refund of a duplicate payment, a discount on an Enterprise quote,
//   extending upgrades and support, on-site training beyond what was bought; beside approvals already drafted,
//   pending, approved, rejected and withdrawn.
// - A ticket waiting on an R&D task that is ready to be completed, its notes saying what was fixed and in which version.
// - Replies worth reviewing: one promising what nobody can back, one curt; and a customer asking for a person.
//
// Times are relative to the import (types.ts).

const content: DemoContent = {
  language: 'zh-CN',
  staff: [
    {
      key: 'supervisor',
      username: 'shenjiayi',
      name: '沈嘉怡',
      permissionSet: 'support-supervisor',
    },
    {
      key: 'agentA',
      username: 'limingxuan',
      name: '李明轩',
      permissionSet: 'support-agent',
    },
    {
      key: 'agentB',
      username: 'wangsiqi',
      name: '王思琪',
      permissionSet: 'support-agent',
    },
  ],
  services: [
    {
      key: 'standard',
      name: '专业版技术支持',
      description:
        '专业版附带的 1 年升级与技术支持：工作日 9:00–18:00 远程处理部署、升级、配置和故障问题，首次响应不超过 12 小时，按优先级设定更短的时限。',
    },
    {
      key: 'premium',
      name: '企业版优先支持',
      description:
        '企业版附带的 1 年优先支持：7×24 小时受理，首次响应不超过 4 小时，紧急故障 30 分钟内响应。',
    },
    {
      key: 'basic',
      name: '社区咨询',
      description:
        '社区版用户与未购买支持服务的咨询：使用问题解答与转交，不承诺响应和解决时限。',
    },
  ],
  tags: [
    {
      key: 'deploy',
      name: '部署升级',
      color: 'blue',
      description: '安装部署、版本升级、回滚、备份与迁移',
    },
    {
      key: 'modeling',
      name: '数据建模',
      color: 'teal',
      description: '数据表、字段、关系、导入导出',
    },
    {
      key: 'workflow',
      name: '工作流',
      color: 'green',
      description: '业务流程、自动处理、审批、定时任务、通知',
    },
    {
      key: 'permission',
      name: '权限',
      color: 'pink',
      description: '角色、页面与操作权限、数据范围、字段权限',
    },
    {
      key: 'plugin',
      name: '插件',
      color: 'gray',
      description: '官方插件、商业插件和客户自研插件',
    },
    {
      key: 'datasource',
      name: '数据源',
      color: 'orange',
      description: '外部数据库、API 与第三方系统对接',
    },
    {
      key: 'auth',
      name: '认证登录',
      color: 'blue',
      description: '登录、会话、API Key、LDAP、SAML、企业微信、飞书、钉钉登录',
    },
    {
      key: 'studio',
      name: 'Studio 与 Agent',
      color: 'violet',
      description: '运行环境、Agent 任务、合并前检查、成本控制、升级任务',
    },
    {
      key: 'performance',
      name: '性能',
      color: 'amber',
      description: '页面慢、接口超时、执行积压',
    },
    {
      key: 'license',
      name: '授权许可',
      color: 'amber',
      description: '版本、授权开通、续购、报价、发票与退款',
    },
    {
      key: 'feature',
      name: '功能建议',
      color: 'violet',
      description: '客户提出的新需求',
    },
    {
      key: 'outage',
      name: '系统故障',
      color: 'red',
      description: '影响业务的故障',
    },
  ],
  companies: [
    {
      key: 'hengtong',
      name: '恒通精密制造有限公司',
      shortName: '恒通精密',
      type: 'direct',
      industry: 'manufacturing',
      state: 'CN-32',
      city: '苏州市',
      address: '工业园区星湖街 328 号',
      website: 'https://hengtong.demo.example',
      linkedin: 'https://www.linkedin.com/company/hengtong-precision',
      employees: '1001-5000',
      annualRevenue: '2860000000.00',
      description:
        '汽车零部件精密加工企业，两个生产基地的 MES、设备管理和质量系统都建在 NocoBase 企业版上。本月起用 Studio 让 Agent 团队为新投产的三号基地搭建系统，问题集中在这几周。',
      owner: 'agentA',
      shareTickets: true,
    },
    {
      key: 'yunfan',
      name: '云帆物流科技有限公司',
      shortName: '云帆物流',
      type: 'direct',
      industry: 'logistics',
      state: 'CN-31',
      city: '上海市',
      address: '浦东新区张江路 1158 号',
      website: 'https://yunfan.demo.example',
      linkedin: 'https://www.linkedin.com/company/yunfan-logistics',
      employees: '501-1000',
      annualRevenue: '960000000.00',
      description:
        '城配物流服务商，调度看板、运单管理和司机移动端都用 NocoBase 专业版搭建。一年的升级与技术支持 20 天后到期，正在走续购流程。',
      owner: 'agentB',
      shareTickets: false,
    },
    {
      key: 'kangrui',
      name: '康瑞医疗器械股份有限公司',
      shortName: '康瑞医疗',
      type: 'direct',
      industry: 'medical',
      state: 'CN-33',
      city: '杭州市',
      address: '滨江区江陵路 2028 号',
      website: 'https://kangrui.demo.example',
      linkedin: 'https://www.linkedin.com/company/kangrui-medical',
      employees: '201-500',
      annualRevenue: '420000000.00',
      description:
        '二类医疗器械生产商，质量与追溯系统建在 NocoBase 企业版上，重视合规与审计日志，质量部通过客户门户提交问题。',
      owner: 'agentA',
      shareTickets: true,
    },
    {
      key: 'xinghe',
      name: '星禾零售连锁有限公司',
      shortName: '星禾零售',
      type: 'direct',
      industry: 'retail',
      state: 'CN-51',
      city: '成都市',
      address: '锦江区红星路三段 99 号',
      website: null,
      linkedin: 'https://www.linkedin.com/company/xinghe-retail',
      employees: '1001-5000',
      annualRevenue: '3500000000.00',
      description:
        '西南地区 120 家门店的生活超市连锁，门店运营和价目管理系统用 NocoBase 专业版搭建。升级与技术支持已于半个月前到期，续购尚未签署。',
      owner: 'agentB',
      shareTickets: false,
    },
    {
      key: 'qingshi',
      name: '青石教育科技有限公司',
      shortName: '青石教育',
      type: 'direct',
      industry: 'education',
      state: 'CN-11',
      city: '北京市',
      address: '海淀区中关村大街 27 号',
      website: 'https://qingshi.demo.example',
      linkedin: 'https://www.linkedin.com/company/qingshi-edu',
      employees: '51-200',
      annualRevenue: '32000000.00',
      description:
        'K12 教务平台运营方，排课和选课系统基于 NocoBase 专业版，开学季访问量是平时的五倍。',
      owner: 'agentA',
      shareTickets: false,
    },
    {
      key: 'dingxin',
      name: '鼎信软件有限公司',
      shortName: '鼎信软件',
      type: 'partner',
      industry: 'software',
      state: 'CN-44',
      city: '深圳市',
      address: '南山区科技园科苑路 15 号',
      website: 'https://dingxin.demo.example',
      linkedin: 'https://www.linkedin.com/company/dingxin-software',
      employees: '11-50',
      annualRevenue: '18000000.00',
      description:
        'NocoBase 实施合作伙伴，为华南的制造和贸易企业交付基于 NocoBase 的业务系统，并提供一线支持。企业版的升级与技术支持十天后到期。',
      owner: 'supervisor',
      shareTickets: true,
    },
    {
      key: 'haichuan',
      name: '海川优选电子商务有限公司',
      shortName: '海川优选',
      type: 'direct',
      industry: 'ecommerce',
      state: 'CN-44',
      city: '广州市',
      address: '天河区珠江新城华夏路 10 号',
      website: 'https://haichuan.demo.example',
      linkedin: 'https://www.linkedin.com/company/haichuan-fresh',
      employees: '51-200',
      annualRevenue: '45000000.00',
      description:
        '生鲜电商平台，订单中台用 NocoBase 专业版搭建，通过工作流和仓储系统对接。',
      owner: 'agentB',
      shareTickets: false,
    },
    {
      key: 'huaxin',
      name: '华信通信技术有限公司',
      shortName: '华信通信',
      type: 'direct',
      industry: 'telecom',
      state: 'CN-42',
      city: '武汉市',
      address: '东湖高新区光谷大道 77 号',
      website: 'https://huaxin.demo.example',
      linkedin: 'https://www.linkedin.com/company/huaxin-telecom',
      employees: '1001-5000',
      annualRevenue: '1650000000.00',
      description:
        '区域运营商的 IT 服务商，工单与计费管理一直跑在 NocoBase 2 企业版上，升级期内正在迁移到 NocoBase 3，夜间变更窗口多。',
      owner: 'agentA',
      shareTickets: true,
    },
    {
      key: 'jinhe',
      name: '金禾融资租赁有限公司',
      shortName: '金禾租赁',
      type: 'direct',
      industry: 'finance',
      state: 'CN-12',
      city: '天津市',
      address: '和平区南京路 189 号',
      website: 'https://jinhe.demo.example',
      linkedin: 'https://www.linkedin.com/company/jinhe-leasing',
      employees: '201-500',
      annualRevenue: '520000000.00',
      description:
        '设备融资租赁公司，合同审批和租后管理建在 NocoBase 专业版上，审计要求严格，所有变更需要留痕。',
      owner: 'supervisor',
      shareTickets: false,
    },
    {
      key: 'lvyuan',
      name: '绿源新能源科技有限公司',
      shortName: '绿源新能源',
      type: 'direct',
      industry: 'energy',
      state: 'CN-34',
      city: '合肥市',
      address: '高新区创新大道 2800 号',
      website: 'https://lvyuan.demo.example',
      linkedin: 'https://www.linkedin.com/company/lvyuan-energy',
      employees: '501-1000',
      annualRevenue: '1200000000.00',
      description:
        '光伏电站运维企业，巡检和报修系统基于 NocoBase 专业版，现场工程师用手机端填报。下个月起升级到企业版，并为两家子公司各部署一套。',
      owner: 'agentB',
      shareTickets: true,
    },
    {
      key: 'zhongjian',
      name: '中建远航工程有限公司',
      shortName: '中建远航',
      type: 'direct',
      industry: 'construction',
      state: 'CN-43',
      city: '长沙市',
      address: '岳麓区麓谷大道 627 号',
      website: null,
      linkedin: 'https://www.linkedin.com/company/zhongjian-yuanhang',
      employees: '5000+',
      annualRevenue: '18600000000.00',
      description:
        '大型施工企业，项目部分散在全国。项目协同系统部署在内网的 NocoBase 企业版上，有信创数据库和离线交付的要求。',
      owner: 'agentA',
      shareTickets: false,
    },
    {
      key: 'renhe',
      name: '仁和健康管理有限公司',
      shortName: '仁和健康',
      type: 'direct',
      industry: 'healthcare',
      state: 'CN-37',
      city: '青岛市',
      address: '市南区香港中路 61 号',
      website: 'https://renhe.demo.example',
      linkedin: 'https://www.linkedin.com/company/renhe-health',
      employees: '51-200',
      annualRevenue: '38000000.00',
      description:
        '连锁体检机构，刚购买 NocoBase 专业版搭建预约与报告系统，技术支持两周后随部署开始。',
      owner: 'agentB',
      shareTickets: false,
    },
    {
      key: 'yuelai',
      name: '悦来酒店管理集团',
      shortName: '悦来酒店',
      type: 'direct',
      industry: 'hospitality',
      state: 'CN-53',
      city: '昆明市',
      address: '盘龙区北京路 1088 号',
      website: 'https://yuelai.demo.example',
      linkedin: 'https://www.linkedin.com/company/yuelai-hotels',
      employees: '1001-5000',
      annualRevenue: '2100000000.00',
      description:
        '西南地区 40 家中高端酒店，用 NocoBase 社区版自建了营业日报和会员管理，只购买了基础咨询。',
      owner: 'agentA',
      shareTickets: true,
    },
    {
      key: 'mingshi',
      name: '明视传媒有限公司',
      shortName: '明视传媒',
      type: 'direct',
      industry: 'media',
      state: 'CN-33',
      city: '宁波市',
      address: '鄞州区天童南路 588 号',
      website: 'https://mingshi.demo.example',
      linkedin: null,
      employees: '11-50',
      annualRevenue: null,
      description:
        '短视频内容公司，用 NocoBase 社区版管理素材和项目，正在试用商业插件，尚未购买任何服务。',
      owner: 'agentB',
      shareTickets: false,
    },
    {
      key: 'tongda',
      name: '通达数码分销有限公司',
      shortName: '通达数码',
      type: 'distributor',
      industry: 'equipment',
      state: 'CN-35',
      city: '厦门市',
      address: '思明区软件园二期观日路 24 号',
      website: 'https://tongda.demo.example',
      linkedin: 'https://www.linkedin.com/company/tongda-digital',
      employees: '201-500',
      annualRevenue: '880000000.00',
      description:
        'NocoBase 渠道合作伙伴，用企业版为华东的分销商交付经销商门户和订单系统，并转交下游客户的问题。',
      owner: 'supervisor',
      shareTickets: true,
    },
  ],
  contacts: [
    {
      key: 'emily',
      company: 'haichuan',
      name: 'Emily Tan',
      jobTitle: '新加坡采购经理',
      phone: null,
      email: 'emily@haichuan.demo.example',
      gender: 'female',
      employed: true,
      primary: false,
      portal: false,
    },
    {
      key: 'zhoujg',
      company: 'hengtong',
      name: '周建国',
      jobTitle: 'IT 经理',
      phone: '13800000101',
      email: 'zhoujianguo@hengtong.demo.example',
      gender: 'male',
      employed: true,
      primary: true,
      portal: true,
    },
    {
      key: 'wumin',
      company: 'hengtong',
      name: '吴敏',
      jobTitle: '生产信息化专员',
      phone: '13800000102',
      email: 'wumin@hengtong.demo.example',
      gender: 'female',
      employed: true,
      primary: false,
      portal: true,
    },
    {
      key: 'qianli',
      company: 'hengtong',
      name: '钱丽',
      jobTitle: '采购主管',
      phone: '13800000103',
      email: 'qianli@hengtong.demo.example',
      gender: 'female',
      employed: true,
      primary: false,
      portal: true,
    },
    {
      key: 'zhenghao',
      company: 'hengtong',
      name: '郑浩然',
      jobTitle: '前 IT 主管',
      phone: null,
      email: 'zhenghaoran@hengtong.demo.example',
      gender: 'male',
      employed: false,
      primary: false,
      portal: false,
    },
    {
      key: 'chensy',
      company: 'yunfan',
      name: '陈思远',
      jobTitle: '运维总监',
      phone: '13800000201',
      email: 'chensiyuan@yunfan.demo.example',
      gender: 'male',
      employed: true,
      primary: true,
      portal: true,
    },
    {
      key: 'linxiao',
      company: 'yunfan',
      name: '林晓',
      jobTitle: '调度主管',
      phone: '13800000202',
      email: 'linxiao@yunfan.demo.example',
      gender: 'female',
      employed: true,
      primary: false,
      portal: true,
    },
    {
      key: 'zhaoxue',
      company: 'kangrui',
      name: '赵雪梅',
      jobTitle: '质量与合规经理',
      phone: '13800000301',
      email: 'zhaoxuemei@kangrui.demo.example',
      gender: 'female',
      employed: true,
      primary: true,
      portal: true,
    },
    {
      key: 'sunli',
      company: 'kangrui',
      name: '孙立伟',
      jobTitle: '信息科工程师',
      phone: '13800000302',
      email: 'sunliwei@kangrui.demo.example',
      gender: 'male',
      employed: true,
      primary: false,
      portal: false,
    },
    {
      key: 'hejing',
      company: 'xinghe',
      name: '何静',
      jobTitle: '运营经理',
      phone: '13800000401',
      email: 'hejing@xinghe.demo.example',
      gender: 'female',
      employed: true,
      primary: true,
      portal: true,
    },
    {
      key: 'yangfan',
      company: 'xinghe',
      name: '杨帆',
      jobTitle: '门店系统管理员',
      phone: '13800000402',
      email: 'yangfan@xinghe.demo.example',
      gender: 'male',
      employed: true,
      primary: false,
      portal: true,
    },
    {
      key: 'mali',
      company: 'xinghe',
      name: '马丽娟',
      jobTitle: '前采购专员',
      phone: null,
      email: 'malijuan@xinghe.demo.example',
      gender: 'female',
      employed: false,
      primary: false,
      portal: false,
    },
    {
      key: 'liuyang',
      company: 'qingshi',
      name: '刘洋',
      jobTitle: '教务信息化负责人',
      phone: '13800000501',
      email: 'liuyang@qingshi.demo.example',
      gender: 'male',
      employed: true,
      primary: true,
      portal: true,
    },
    {
      key: 'huanglei',
      company: 'qingshi',
      name: '黄佳蕾',
      jobTitle: '教务老师',
      phone: '13800000502',
      email: 'huangjialei@qingshi.demo.example',
      gender: 'female',
      employed: true,
      primary: false,
      portal: true,
    },
    {
      key: 'gaofeng',
      company: 'dingxin',
      name: '高峰',
      jobTitle: '技术合伙人',
      phone: '13800000601',
      email: 'gaofeng@dingxin.demo.example',
      gender: 'male',
      employed: true,
      primary: true,
      portal: true,
    },
    {
      key: 'xunan',
      company: 'dingxin',
      name: '徐楠',
      jobTitle: '实施工程师',
      phone: '13800000602',
      email: 'xunan@dingxin.demo.example',
      gender: 'female',
      employed: true,
      primary: false,
      portal: true,
    },
    {
      key: 'luoting',
      company: 'haichuan',
      name: '罗雅婷',
      jobTitle: '电商运营总监',
      phone: '13800000701',
      email: 'luoyating@haichuan.demo.example',
      gender: 'female',
      employed: true,
      primary: true,
      portal: true,
    },
    {
      key: 'xielei',
      company: 'haichuan',
      name: '谢振磊',
      jobTitle: '客服主管',
      phone: '13800000702',
      email: 'xiezhenlei@haichuan.demo.example',
      gender: 'male',
      employed: true,
      primary: false,
      portal: true,
    },
    {
      key: 'handong',
      company: 'haichuan',
      name: '韩冬',
      jobTitle: '财务经理',
      phone: '13800000703',
      email: 'handong@haichuan.demo.example',
      gender: 'male',
      employed: true,
      primary: false,
      portal: true,
    },
    {
      key: 'caizhiqiang',
      company: 'huaxin',
      name: '蔡志强',
      jobTitle: '运维经理',
      phone: '13800000801',
      email: 'caizhiqiang@huaxin.demo.example',
      gender: 'male',
      employed: true,
      primary: true,
      portal: true,
    },
    {
      key: 'dengyuting',
      company: 'huaxin',
      name: '邓婷',
      jobTitle: '计费系统工程师',
      phone: '13800000802',
      email: 'dengting@huaxin.demo.example',
      gender: 'female',
      employed: true,
      primary: false,
      portal: false,
    },
    {
      key: 'fangjunjie',
      company: 'huaxin',
      name: '方俊杰',
      jobTitle: '网络工程师',
      phone: null,
      email: 'fangjunjie@huaxin.demo.example',
      gender: 'male',
      employed: true,
      primary: false,
      portal: false,
    },
    {
      key: 'pengshuhua',
      company: 'jinhe',
      name: '彭淑华',
      jobTitle: '信息部主管',
      phone: '13800000901',
      email: 'pengshuhua@jinhe.demo.example',
      gender: 'female',
      employed: true,
      primary: true,
      portal: true,
    },
    {
      key: 'jiangwenbo',
      company: 'jinhe',
      name: '蒋博',
      jobTitle: '内审专员',
      phone: '13800000902',
      email: 'jiangbo@jinhe.demo.example',
      gender: 'male',
      employed: true,
      primary: false,
      portal: false,
    },
    {
      key: 'cuiguoliang',
      company: 'lvyuan',
      name: '崔国良',
      jobTitle: '运维总监',
      phone: '13800001001',
      email: 'cuiguoliang@lvyuan.demo.example',
      gender: 'male',
      employed: true,
      primary: true,
      portal: true,
    },
    {
      key: 'tanxiaoyu',
      company: 'lvyuan',
      name: '谭宇',
      jobTitle: '现场工程师',
      phone: '13800001002',
      email: 'tanyu@lvyuan.demo.example',
      gender: 'male',
      employed: true,
      primary: false,
      portal: false,
    },
    {
      key: 'liangmengqi',
      company: 'lvyuan',
      name: '梁梦琪',
      jobTitle: '调度员',
      phone: null,
      email: 'liangmengqi@lvyuan.demo.example',
      gender: 'female',
      employed: true,
      primary: false,
      portal: false,
    },
    {
      key: 'songjianhua',
      company: 'zhongjian',
      name: '宋建华',
      jobTitle: '信息中心主任',
      phone: '13800001101',
      email: 'songjianhua@zhongjian.demo.example',
      gender: 'male',
      employed: true,
      primary: true,
      portal: true,
    },
    {
      key: 'yuanlijun',
      company: 'zhongjian',
      name: '袁丽',
      jobTitle: '项目助理',
      phone: '13800001102',
      email: 'yuanli@zhongjian.demo.example',
      gender: 'female',
      employed: true,
      primary: false,
      portal: false,
    },
    {
      key: 'panzhiyong',
      company: 'zhongjian',
      name: '潘志勇',
      jobTitle: '项目经理',
      phone: null,
      email: 'panzhiyong@zhongjian.demo.example',
      gender: 'male',
      employed: true,
      primary: false,
      portal: false,
    },
    {
      key: 'dumeiling',
      company: 'zhongjian',
      name: '杜美玲',
      jobTitle: '行政主管',
      phone: null,
      email: 'dumeiling@zhongjian.demo.example',
      gender: 'female',
      employed: true,
      primary: false,
      portal: false,
    },
    {
      key: 'xiaoyating',
      company: 'renhe',
      name: '肖雅婷',
      jobTitle: '运营经理',
      phone: '13800001201',
      email: 'xiaoyating@renhe.demo.example',
      gender: 'female',
      employed: true,
      primary: true,
      portal: true,
    },
    {
      key: 'chengkai',
      company: 'renhe',
      name: '程凯',
      jobTitle: 'IT 专员',
      phone: '13800001202',
      email: 'chengkai@renhe.demo.example',
      gender: 'male',
      employed: true,
      primary: false,
      portal: false,
    },
    {
      key: 'weiqiming',
      company: 'yuelai',
      name: '魏启明',
      jobTitle: 'IT 总监',
      phone: '13800001301',
      email: 'weiqiming@yuelai.demo.example',
      gender: 'male',
      employed: true,
      primary: true,
      portal: true,
    },
    {
      key: 'lushuqin',
      company: 'yuelai',
      name: '卢琴',
      jobTitle: '前厅经理',
      phone: '13800001302',
      email: 'luqin@yuelai.demo.example',
      gender: 'female',
      employed: true,
      primary: false,
      portal: false,
    },
    {
      key: 'yezhenyu',
      company: 'yuelai',
      name: '叶振宇',
      jobTitle: '系统管理员',
      phone: null,
      email: 'yezhenyu@yuelai.demo.example',
      gender: 'male',
      employed: true,
      primary: false,
      portal: false,
    },
    {
      key: 'sujiaxin',
      company: 'mingshi',
      name: '苏佳欣',
      jobTitle: '创始人',
      phone: '13800001401',
      email: 'sujiaxin@mingshi.demo.example',
      gender: 'female',
      employed: true,
      primary: true,
      portal: false,
    },
    {
      key: 'lihaoyu',
      company: 'mingshi',
      name: '黎浩',
      jobTitle: '技术负责人',
      phone: '13800001402',
      email: 'lihao@mingshi.demo.example',
      gender: 'male',
      employed: true,
      primary: false,
      portal: true,
    },
    {
      key: 'zhangweidong',
      company: 'tongda',
      name: '张卫东',
      jobTitle: '技术支持经理',
      phone: '13800001501',
      email: 'zhangweidong@tongda.demo.example',
      gender: 'male',
      employed: true,
      primary: true,
      portal: true,
    },
    {
      key: 'wanghuilan',
      company: 'tongda',
      name: '汪慧兰',
      jobTitle: '客服主管',
      phone: '13800001502',
      email: 'wanghuilan@tongda.demo.example',
      gender: 'female',
      employed: true,
      primary: false,
      portal: false,
    },
    {
      key: 'qiuzihao',
      company: 'tongda',
      name: '邱豪',
      jobTitle: '售前工程师',
      phone: null,
      email: 'qiuhao@tongda.demo.example',
      gender: 'male',
      employed: true,
      primary: false,
      portal: false,
    },
  ],
  terms: [
    { company: 'hengtong', service: 'premium', startDays: -200, endDays: 165 },
    { company: 'yunfan', service: 'standard', startDays: -345, endDays: 20 },
    { company: 'kangrui', service: 'premium', startDays: -60, endDays: 305 },
    { company: 'xinghe', service: 'standard', startDays: -380, endDays: -15 },
    { company: 'qingshi', service: 'standard', startDays: -30, endDays: 335 },
    { company: 'dingxin', service: 'premium', startDays: -355, endDays: 10 },
    { company: 'haichuan', service: 'standard', startDays: -150, endDays: 215 },
    { company: 'huaxin', service: 'premium', startDays: -90, endDays: 275 },
    { company: 'jinhe', service: 'standard', startDays: -240, endDays: 125 },
    { company: 'lvyuan', service: 'standard', startDays: -20, endDays: 29 },
    { company: 'lvyuan', service: 'premium', startDays: 30, endDays: 395 },
    { company: 'zhongjian', service: 'premium', startDays: -300, endDays: 65 },
    { company: 'renhe', service: 'standard', startDays: 14, endDays: 379 },
    { company: 'yuelai', service: 'basic', startDays: -180, endDays: 185 },
    { company: 'tongda', service: 'premium', startDays: -120, endDays: 245 },
  ],
  tickets: [
    // hengtong: this week's spike while the third plant is set up, against a ticket a week before.
    {
      key: 'mesSync',
      company: 'hengtong',
      contact: 'wumin',
      title:
        '二号基地 MES 下达的工单从 9 点起没有通过工作流同步到 ERP，报工全部卡住',
      description:
        '今天上午开始，“工单下达后同步 ERP”这条工作流调用 ERP 接口大量返回 504，流程管理的执行记录里全是失败。车间报工依赖 ERP 里的工单，现在只能先记在纸上。',
      priority: 'urgent',
      source: 'email',
      tags: ['workflow', 'outage'],
      owner: 'agentA',
      createdBy: 'agentA',
      createdHoursAgo: 5,
      steps: [
        {
          at: 0.1,
          kind: 'customer',
          text: '电话反馈：二号基地 40 多张工单没下发，车间在等，麻烦尽快看一下。',
        },
        {
          at: 0.4,
          kind: 'note',
          text: '已电话回复：吴老师您好，已收到。我们正在看工作流的执行记录，初步看是 ERP 网关超时，30 分钟内给您进展。',
        },
        {
          at: 0.6,
          kind: 'customer',
          text: '好的，我们先把最紧急的几张工单手工补录到 ERP，等您的进展。',
        },
        {
          at: 1,
          kind: 'note',
          text: 'ERP 网关连接池被打满，客户重启网关后恢复了一部分。失败的执行需要在工作流里按顺序重新执行，已建任务。',
        },
        {
          at: 1.1,
          kind: 'note',
          text: '已电话回复：吴老师，网关已恢复，新下达的工单可以正常同步了。之前失败的执行正在重新执行，大约一小时内完成。',
        },
        {
          at: 1.6,
          kind: 'customer',
          text: '新工单确实过去了，谢谢。失败的那些下午两点交货要用，来得及吗？',
        },
        {
          at: 1.8,
          kind: 'note',
          text: '已电话回复：来得及，按下达时间顺序重新执行，两点前能处理完，有异常我马上告诉您。',
        },
        {
          at: 2.5,
          kind: 'note',
          text: '已重新执行 28 条，剩余 12 条在 ERP 侧校验失败，正在核对失败原因。',
        },
        { at: 2.6, kind: 'participants', add: ['supervisor'] },
        {
          at: 3,
          kind: 'customer',
          text: '还有 12 张工单没过去，下午两点要交货，请再确认一下。',
        },
        {
          at: 3.5,
          kind: 'note',
          text: '失败的 12 张工单物料编码在 ERP 里不存在，需要客户 ERP 管理员确认编码映射。',
        },
        {
          at: 4.2,
          kind: 'note',
          text: '已联系客户 ERP 管理员，对方正在核对编码，核对完由我们协助重新执行。',
        },
      ],
    },
    {
      key: 'terminalLogin',
      company: 'hengtong',
      contact: 'zhoujg',
      title: '三号基地 6 台车间终端提示登录已过期，重新登录后马上又被退出',
      description:
        '从早班开始，这几台终端一登录系统就被退回登录页，其他基地的终端都正常。工人现在只能到班组长的电脑上报工。',
      priority: 'high',
      source: 'portal',
      tags: ['auth'],
      owner: null,
      createdBy: 'agentA',
      createdHoursAgo: 3,
      steps: [
        { at: 0.5, by: 'supervisor', kind: 'assign', to: 'admin' },
        {
          at: 0.8,
          kind: 'customer',
          text: '补充一下：这 6 台都是上周给三号基地新装的终端，老基地的终端没有这个问题。',
        },
        {
          at: 1.5,
          kind: 'note',
          text: '服务端日志里是令牌校验失败，怀疑新终端的系统时间不对，等现场确认。',
        },
        {
          at: 2,
          kind: 'customer',
          text: '中班马上要交接了，工人还是登录不了，有没有临时办法？',
        },
        {
          at: 2.6,
          kind: 'note',
          text: '确认是新终端没有开启网络对时，时间差了十几分钟。临时办法是手工校准时间，准备回复客户，同时建议统一开启自动对时。',
        },
      ],
    },
    {
      key: 'licenseQuota',
      company: 'hengtong',
      contact: 'zhoujg',
      title:
        '三号基地要单独部署一套系统，想确认授权怎么买，请提供报价和开通流程',
      description:
        '三号基地的网络和总部隔离，要单独部署。想确认现有的企业版授权能不能用在这套部署上，如果不能，新授权要怎么买、需要我们准备什么。',
      priority: 'normal',
      source: 'portal',
      tags: ['license'],
      owner: null,
      createdBy: 'agentA',
      createdHoursAgo: 30,
      steps: [
        { at: 0.4, kind: 'assign', to: 'agentA' },
        {
          at: 0.8,
          kind: 'customer',
          text: '三号基地大约 200 个账号，下个月投产。',
        },
        {
          at: 1.2,
          kind: 'reply',
          text: '明白。企业版授权不限制应用数量和用户数，三号基地的部署可以沿用现有授权；网络隔离可以走离线交付，需要的部署服务我们和销售确认后给您报价。三号基地用的和总部是同一套应用吗？',
        },
        {
          at: 1.6,
          kind: 'customer',
          text: '应用一样，只是数据分开。网络方案我们内部还在定，今天下午给您答复。',
        },
        {
          at: 2,
          kind: 'reply',
          text: '周经理您好，部署服务的报价单正在准备，想再确认一下：三号基地的应用是从总部环境发布过去，还是独立维护？这会影响建议的方案。',
        },
        { at: 2.1, kind: 'pause', substatus: 'waitingCustomer' },
        {
          at: 6,
          kind: 'note',
          text: '报价单草稿已发给销售复核，等客户确认网络方案后发出。',
        },
      ],
    },
    // On the 24×7 service: its first response is close.
    {
      key: 'billingReconcile',
      company: 'hengtong',
      contact: 'zhoujg',
      title: 'Studio 用量记录和模型服务商账单差了 3 笔，请帮忙核对差异原因',
      description:
        '我们按 Studio 的运行记录和用量统计逐笔核对了本月三号基地项目的模型调用，和模型服务商的账单对不上。财务要据此把费用分摊到各项目预算，想弄清楚应该以哪边为准。',
      priority: 'normal',
      source: 'portal',
      tags: ['studio'],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 1.75,
      steps: [
        { at: 0.25, kind: 'assign', to: 'agentB' },
        {
          at: 0.5,
          kind: 'customer',
          text: '差异的 3 笔调用记录已发到您的邮箱。',
        },
        {
          at: 0.8,
          kind: 'note',
          text: '3 笔都是月底最后一小时的调用，服务商按结算时区归到了下月，等客户确认结算口径。',
        },
        { at: 1.4, kind: 'customer', text: '我们月底要结账，今天能有结果吗？' },
      ],
    },
    // A how-to the help center answers, waiting for its first reply.
    {
      key: 'backupRestore',
      company: 'hengtong',
      contact: 'wumin',
      title: '三号基地的新环境想做定期备份，备份和恢复具体怎么操作？',
      description:
        '三号基地的 Agent 团队刚把应用搭起来，上线前想先把备份做好。想知道数据库和上传的附件分别怎么备份，出问题时怎么恢复。',
      priority: 'normal',
      source: 'portal',
      tags: ['deploy'],
      owner: null,
      createdBy: 'agentA',
      createdHoursAgo: 4,
      steps: [
        {
          at: 0.3,
          kind: 'customer',
          text: '我们是 Docker 部署的，数据库是 PostgreSQL，附件存在服务器本地。',
        },
        {
          at: 1,
          kind: 'customer',
          text: '备份能不能每天自动做？一般保留多少份比较合适？',
        },
        { at: 2.5, kind: 'customer', text: '恢复的时候需要先停掉服务吗？' },
      ],
    },
    // A refund only an approval grants: the customer asks for it, nobody has started one.
    {
      key: 'duplicatePurchase',
      company: 'hengtong',
      contact: 'qianli',
      title: '续购升级与技术支持时重复付了一次款，请退回多付的 20,000 元',
      description:
        '本月初 IT 部在线下单续购了一年的升级与技术支持，采购部不知道，又按合同走了一遍付款。两笔各 20,000 元都已付出，实际只需要续购一次。',
      priority: 'high',
      source: 'portal',
      tags: ['license'],
      owner: null,
      createdBy: 'agentA',
      createdHoursAgo: 20,
      steps: [
        { at: 0.5, kind: 'assign', to: 'agentA' },
        {
          at: 1,
          kind: 'reply',
          text: '钱主管您好，已收到，我们正在和财务核对这两笔订单和付款记录，核对清楚后给您答复。',
        },
        {
          at: 3,
          kind: 'note',
          text: '财务确认两笔付款都已到账，服务期只按第一笔延长。第二笔属于重复付款，可以原路退回；金额超过 1000 元，需要走退款审批，由财务复核。',
        },
        {
          at: 6,
          kind: 'customer',
          text: '既然已经核对清楚，麻烦尽快把多付的 20,000 元原路退回，我们月底要关账。',
        },
      ],
    },
    {
      key: 'excelEncoding',
      company: 'hengtong',
      contact: 'zhenghao',
      title: '设备点检列表导出为 Excel 后中文列名全部显示为乱码',
      description:
        '页面上显示都正常，下载下来用 Excel 打开才乱。换了两台电脑、两个 Excel 版本，结果都一样。',
      priority: 'low',
      source: 'email',
      tags: ['modeling'],
      owner: 'agentA',
      createdBy: 'agentA',
      createdHoursAgo: 200,
      steps: [
        {
          at: 3,
          kind: 'note',
          text: '已电话回复：郑工您好，已复现。导出是贵司应用里自己的功能，生成文件时的编码设置有问题，我们把修改说明发给您，交给贵司的 Agent 改即可；临时可以先导出 CSV 再用 Excel 导入。',
        },
        {
          at: 5,
          kind: 'customer',
          viaMail: true,
          text: 'CSV 可以打开，但字段多的时候列会错位，有没有别的办法？',
        },
        {
          at: 6,
          kind: 'note',
          text: '已电话回复：导入 CSV 时选择逗号分隔并指定 UTF-8 编码，列就不会错位了。操作步骤已发到您的邮箱。',
        },
        {
          at: 20,
          kind: 'note',
          text: '客户的 Agent 已按修改说明改好，客户计划周四发布。',
        },
        {
          at: 25,
          kind: 'customer',
          viaMail: true,
          text: '步骤可行，谢谢。Agent 已经改好了，我们打算周四发布，正好要交月度报表，发布前要检查什么吗？',
        },
        {
          at: 26,
          kind: 'note',
          text: '已电话回复：发布前用一份带中文列名的数据导出一次，用 Excel 打开确认即可，不影响您周四交报表。',
        },
        {
          at: 46,
          kind: 'note',
          text: '已电话回复：看到贵司已经发布，再导出一次确认即可，如还有问题随时联系。',
        },
        {
          at: 47,
          kind: 'customer',
          viaMail: true,
          text: '发布后试了一下，中文列名正常了，谢谢。',
        },
        {
          at: 47.5,
          kind: 'note',
          text: '已电话回复：不客气，这张工单我们先完成，再有问题随时联系。',
        },
        { at: 48, kind: 'complete' },
      ],
    },
    {
      key: 'inspectionField',
      company: 'hengtong',
      contact: 'wumin',
      title: '设备点检记录希望增加“点检人工号”字段，方便追溯到人',
      description:
        '质量部门抽查时要能查到每条点检是谁做的，现在记录上只有姓名，重名的时候分不清。',
      priority: 'low',
      source: 'portal',
      tags: ['modeling'],
      owner: null,
      createdBy: 'agentA',
      createdHoursAgo: 350,
      steps: [
        { at: 2, kind: 'assign', to: 'agentA' },
        {
          at: 4,
          kind: 'reply',
          text: '吴老师您好，可以在“设备点检”数据表里加一个工号字段，再放到表单区块里，我们明天远程帮您配置。',
        },
        { at: 5, kind: 'customer', text: '明天下午可以，字段要必填吗？' },
        {
          at: 5.5,
          kind: 'reply',
          text: '可以在表单区块里设为必填，历史记录不受影响。',
        },
        { at: 8, kind: 'customer', text: '工号是 6 位数字，能加校验吗？' },
        {
          at: 9,
          kind: 'reply',
          text: '可以，字段配置里加上 6 位数字的校验规则就行，明天一起配好。',
        },
        { at: 30, kind: 'customer', text: '配好了，质量部抽查过，没有问题。' },
        { at: 30.5, kind: 'complete' },
      ],
    },
    {
      key: 'agentTaskStuck',
      company: 'hengtong',
      contact: 'zhoujg',
      title: 'Studio 里一个 Agent 任务一直停在“执行中”，两个小时没有进展',
      description:
        '我们让 Agent 给三号基地的仓储模块加一个出库审批，任务开始后一直显示执行中，运行记录里最后一条是两个小时前的。',
      priority: 'normal',
      source: 'portal',
      tags: ['studio'],
      owner: null,
      createdBy: 'agentA',
      createdHoursAgo: 520,
      steps: [
        { at: 1, kind: 'assign', to: 'agentA' },
        {
          at: 2,
          kind: 'reply',
          text: '周经理您好，请在运行记录里看一下这个任务最后一步的输出，并告诉我们它用的是哪个运行环境。',
        },
        {
          at: 3,
          kind: 'customer',
          text: '最后一步在跑测试，运行环境是车间机房那台服务器。',
        },
        {
          at: 5,
          kind: 'reply',
          text: '那台服务器的运行环境上午离线过一次，正在执行的工作回到了队列，但当时没有其他在线的运行环境能接手，所以一直在等。那台服务器的运行服务已经恢复，工作已被重新领取，现在可以看到在继续了。',
        },
        { at: 6, kind: 'customer', text: '已经跑完了，测试也过了，谢谢。' },
        { at: 6.5, kind: 'complete' },
      ],
    },
    {
      key: 'upgradeGate',
      company: 'hengtong',
      contact: 'zhoujg',
      title: 'Studio 里 Core 升级任务的 PR 检查一直没通过，不知道该怎么处理',
      description:
        'Core 发布新版本后，我们在 Studio 里建了升级任务，Agent 开了升级 PR，但必需检查一直是红的，不敢合并。',
      priority: 'normal',
      source: 'portal',
      tags: ['deploy', 'studio'],
      owner: null,
      createdBy: 'agentA',
      createdHoursAgo: 690,
      steps: [
        { at: 1, kind: 'assign', to: 'agentA' },
        {
          at: 2,
          kind: 'reply',
          text: '周经理您好，请把 PR 检查里失败的那一项和日志发给我们看一下。',
        },
        {
          at: 4,
          kind: 'customer',
          text: '是类型检查和构建失败，报错在我们自己写的一个报工插件里，用到的接口新版本调整过。',
        },
        {
          at: 5,
          kind: 'reply',
          text: '是的，按目标版本的升级说明把插件里的旧写法改为新接口即可。也可以在任务里评论，请 Agent 按报错修改插件，提交后检查会重新运行。',
        },
        {
          at: 7,
          kind: 'customer',
          text: '让 Agent 改完检查已经通过了，我们验收后合并了 PR。',
        },
        { at: 7.5, kind: 'complete' },
      ],
    },
    {
      key: 'studioOnboarding',
      company: 'hengtong',
      contact: 'zhoujg',
      title: '准备用 Studio 让 Agent 团队搭建三号基地的系统，想了解上手步骤',
      description:
        '三号基地下个季度投产，系统想交给 Agent 团队来搭，我们的工程师负责审查和验收。想先了解要做哪些准备。',
      priority: 'low',
      source: 'portal',
      tags: ['studio'],
      owner: null,
      createdBy: 'agentA',
      createdHoursAgo: 900,
      steps: [
        { at: 1, kind: 'assign', to: 'agentA' },
        {
          at: 2,
          kind: 'reply',
          text: '周经理您好，一般先部署 Studio 并连接 Git 平台，再接入运行环境、配置 Agent，然后创建项目、配置检查与预览，最后邀请成员。入门文档已发到您邮箱。',
        },
        {
          at: 3,
          kind: 'customer',
          text: '运行环境可以放在我们自己的服务器上吗？',
        },
        {
          at: 4,
          kind: 'reply',
          text: '可以，运行环境跑在你们自己的机器上，Studio 负责调度、记录和治理。',
        },
        { at: 6, kind: 'customer', text: '明白了，我们先准备机器。' },
        { at: 6.5, kind: 'complete' },
      ],
    },
    // yunfan.
    {
      key: 'dispatchSlow',
      company: 'yunfan',
      contact: 'linxiao',
      title: '早高峰调度看板要 30 秒以上才能打开，调度员只能先用纸质单派车',
      description:
        '调度看板是一个列表页，运单表里有 80 万条记录。这周开始越来越明显，其他页面都正常，只有这个看板一直转圈，刷新也没用。',
      priority: 'high',
      source: 'feishu',
      group: 'yunfanSupport',
      tags: ['performance'],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 26,
      steps: [
        { at: 0.5, kind: 'assign', to: 'agentB' },
        {
          at: 1,
          kind: 'reply',
          text: '林主管您好，我们已拿到慢请求的日志，正在和研发一起定位，今天内给您初步结论。',
        },
        {
          at: 1.5,
          kind: 'customer',
          text: '好的。现在大约有 20 位调度员受影响，早高峰是 7 点到 9 点。',
        },
        {
          at: 1.8,
          kind: 'reply',
          chat: 'inChannel',
          text: '收到，我们会重点看这个时间段的数据。',
        },
        {
          at: 3,
          kind: 'note',
          text: '慢查询集中在运单表按“车辆 + 状态”的筛选和排序，数据库里缺少复合索引。',
        },
        { at: 3.1, kind: 'participants', add: ['agentA'] },
        {
          at: 6,
          kind: 'customer',
          text: '今天下午不慢了，是不是你们调整了什么？',
        },
        {
          at: 7,
          kind: 'reply',
          text: '下午调度量小，还没有做调整。优化方案在评审，预计明天早高峰前上线一部分。',
        },
        {
          at: 12,
          kind: 'note',
          text: '加索引需要客户在数据库上执行，会锁表几分钟，建议排到今晚 11 点的窗口。',
        },
        {
          at: 20,
          kind: 'customer',
          from: 'chensy',
          text: '今天早上比昨天还慢，调度员已经在抱怨了，请问有什么临时办法吗？',
        },
        { at: 20.5, kind: 'participants', add: ['supervisor'] },
        {
          at: 22,
          kind: 'note',
          text: '索引已经加上，但看板默认按关联字段“车辆位置”排序，还是慢，研发继续分析执行计划。',
        },
        {
          at: 24,
          kind: 'note',
          text: '临时方案：把看板表格的默认排序改为创建时间，自动刷新从 10 秒调到 60 秒，等客户同意后操作。',
        },
      ],
    },
    // Extending upgrades and support, which only an approval grants.
    {
      key: 'renewalQuote',
      company: 'yunfan',
      contact: 'chensy',
      title: '升级与技术支持 20 天后到期，续购流程要三周，能否先顺延一个月',
      description:
        '我们打算续购升级与技术支持，也在考虑升级到企业版，但采购要走比价和法务，预计三周左右。担心中间断了支持，正好赶上我们下个月的版本升级。',
      priority: 'normal',
      source: 'portal',
      tags: ['license'],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 3.4,
      steps: [
        { at: 0.75, kind: 'assign', to: 'agentB' },
        {
          at: 1.5,
          kind: 'customer',
          text: '另外想了解一下，企业版的优先支持和现在的支持在响应时间上差多少？',
        },
        {
          at: 2,
          kind: 'note',
          text: '客户的升级与技术支持 20 天后到期，续购合同预计三周后才能签。顺延服务需要走服务延期审批。',
        },
        {
          at: 3,
          kind: 'customer',
          text: '如果合同来不及，能不能先把现在的升级与技术支持延长一个月，等合同签了再接上？',
        },
      ],
    },
    {
      key: 'gpsDrift',
      company: 'yunfan',
      contact: 'chensy',
      title: '司机移动端的“获取定位”在部分安卓机型上偏差很大，签到失败',
      description:
        '司机在地下车库出口用移动端签到时，定位会偏出两三公里，人在仓库门口也签不上，只能找调度确认。开到地面之后基本就正常了。',
      priority: 'normal',
      source: 'feishu',
      group: 'yunfanSupport',
      tags: ['feature'],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 200,
      steps: [
        { at: 1.5, kind: 'assign', to: 'admin' },
        {
          at: 3,
          kind: 'reply',
          text: '陈总您好，能否提供出现问题的机型和系统版本？我们这边先按常见机型测试。',
        },
        {
          at: 4,
          kind: 'customer',
          text: '出问题的司机不少，今天又有 8 个人签到失败，能不能先人工补签？',
        },
        {
          at: 5,
          kind: 'reply',
          text: '补签在你们系统里由调度在签到表上补录即可。签到失败的名单和机型信息也请发给我们。',
        },
        {
          at: 24,
          kind: 'customer',
          text: '主要是两款千元机，系统版本都是安卓 12，名单和机型整理成表格私信发您了。',
        },
        {
          at: 25,
          kind: 'note',
          text: '已在两款机型上复现，浏览器首次定位用的是网络定位，误差最大。',
        },
        { at: 25.5, kind: 'participants', add: ['agentA'] },
        {
          at: 26,
          kind: 'reply',
          text: '收到，移动端的定位字段会在下个版本里改为优先使用高精度定位，发布后我们回访确认效果。',
        },
        { at: 26.1, kind: 'pause', substatus: 'scheduled', untilHours: 20 },
        {
          at: 40,
          kind: 'note',
          text: '改动已进入测试，两款机型的误差降到 50 米以内。',
        },
      ],
    },
    {
      key: 'bulkImport',
      company: 'yunfan',
      contact: 'linxiao',
      title: '批量导入 35 个仓库账号时提示第 12 行格式错误，看不出问题在哪',
      description:
        '用的是我们应用里的账号批量导入，按模板填的，第 12 行看着和其他行没有区别，错误提示也没说是哪一列。仓库下周要启用这批账号。',
      priority: 'normal',
      source: 'email',
      tags: ['modeling'],
      owner: 'agentB',
      createdBy: 'agentB',
      // Closed (after no reply) over a week ago, past the reopening period: the late reply waits in pending mail.
      createdHoursAgo: 300,
      // It came from an address not yet on the contact's record, and waited in pending mail until agentB matched it.
      claimedBy: 'agentB',
      steps: [
        {
          at: 1,
          kind: 'note',
          text: '已电话回复：林主管您好，第 12 行的手机号末尾带了空格，去掉后再导入即可。',
        },
        {
          at: 2,
          kind: 'customer',
          text: '去掉空格后第 20 行也报错了，也是手机号吗？',
        },
        {
          at: 2.5,
          kind: 'note',
          text: '已电话回复：第 20 行是邮箱域名多了一个点，改掉就可以。错误提示只给行号，可以让贵司的 Agent 在提示里加上列名，下次更好找。',
        },
        {
          at: 3,
          kind: 'customer',
          text: '改了以后导入成功了，但还有几个人收不到初始密码邮件。',
        },
        {
          at: 4,
          kind: 'customer',
          text: '是哪几个邮箱收不到？我们可以换个邮箱。',
        },
        {
          at: 4.5,
          kind: 'note',
          text: '已电话回复：正在查邮件发送记录，查到后马上告诉您。',
        },
        {
          at: 5,
          kind: 'note',
          text: '已电话回复：这几个邮箱的公司邮件网关把通知当成了垃圾邮件，请贵司 IT 把发件地址加入白名单，我们已重新发送。',
        },
        { at: 5.1, kind: 'pause', substatus: 'waitingCustomer' },
        {
          at: 30,
          kind: 'note',
          text: '已发提醒邮件，确认账号是否都登录成功。',
        },
        {
          at: 100,
          kind: 'note',
          text: '客户四天没有回复，电话确认已全部登录成功，关闭工单。',
        },
        { at: 100.2, kind: 'complete', substatus: 'closed' },
      ],
    },
    {
      key: 'approvalNotify',
      company: 'yunfan',
      contact: 'linxiao',
      title: '用车申请审批通过后，申请人收不到站内信通知',
      description:
        '用车申请走的是工作流里的审批，审批人能收到待办，但审批通过以后申请人什么提示都没有。',
      priority: 'normal',
      source: 'feishu',
      group: 'yunfanSupport',
      tags: ['workflow'],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 450,
      steps: [
        { at: 1, kind: 'assign', to: 'agentB' },
        {
          at: 2,
          kind: 'reply',
          text: '林主管您好，请问审批通过之后，流程里有没有发通知？收件人是怎么取的？',
        },
        {
          at: 3,
          kind: 'customer',
          text: '有，发的是站内信，收件人取的是做审批的那个人。',
        },
        {
          at: 4,
          kind: 'reply',
          text: '审批通过这一步的操作人是审批人，不是申请人。请让开发者把通知的收件人改为申请记录上的“申请人”字段，部署后就可以了。',
        },
        { at: 5, kind: 'customer', text: '改完以后申请人收到了，谢谢。' },
        { at: 5.5, kind: 'complete' },
      ],
    },
    {
      key: 'oracleTimeout',
      company: 'yunfan',
      contact: 'chensy',
      title: '接入 Oracle 外部数据源后，查询运单历史表经常超时',
      description:
        '运单历史在原来的 Oracle 里，我们在应用里接成了第二个数据库连接。列表页打开那张表经常转一会儿就报超时。',
      priority: 'normal',
      source: 'portal',
      tags: ['datasource', 'performance'],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 880,
      steps: [
        { at: 1, kind: 'assign', to: 'agentB' },
        {
          at: 2,
          kind: 'reply',
          text: '陈总您好，请问超时的这张表有多少数据？列表页默认按哪个字段筛选和排序？',
        },
        {
          at: 4,
          kind: 'customer',
          text: '2000 万行左右，默认按运单日期筛选最近一个月。',
        },
        {
          at: 5,
          kind: 'reply',
          text: '运单日期在 Oracle 上没有索引，每次都是全表扫描。建议请 DBA 在 Oracle 上给这个字段加索引，列表页的默认排序也用同一个字段。',
        },
        { at: 30, kind: 'customer', text: '加了索引以后 3 秒就出来了。' },
        { at: 30.5, kind: 'complete' },
      ],
    },
    // kangrui.
    {
      key: 'udiUpload',
      company: 'kangrui',
      contact: 'zhaoxue',
      title: '上报 UDI 追溯数据的工作流今天一直签名校验失败，下班前必须报送',
      description:
        '我们用工作流调用监管平台接口上报本周的 UDI 数据，执行记录里只返回一个错误码 SIGN_VERIFY_FAILED，自动重试了三次都一样。昨天还是好的，今天早上我们在监管平台换过一次证书。这是监管要求的定期报送，不能延期。',
      // As the customer submitted it, normal and untagged: its triage (`triages` below) sets the priority and tags.
      priority: 'normal',
      source: 'portal',
      tags: [],
      owner: null,
      createdBy: 'agentA',
      createdHoursAgo: 0.42,
      steps: [
        {
          at: 0.3,
          kind: 'note',
          text: '高度怀疑新证书没有更新到上报流程用的服务端配置里，准备核对证书指纹。',
        },
        {
          at: 0.36,
          kind: 'note',
          text: '指纹对过了：服务端配置里还是旧证书。等客户确认新证书的私钥文件后更新配置并重启，再对失败的执行重试一次。',
        },
        {
          at: 0.38,
          kind: 'customer',
          text: '监管平台 17 点截止，麻烦优先处理。',
        },
      ],
      // What a real run of the shipped triage skill found on this ticket when it came in (deepseek-flash,
      // 2026-11-21, skill v5), set on it by the agent itself: triage runs once, as the ticket is created.
      triages: [
        {
          at: 0.005,
          priority: 'high',
          tags: ['workflow', 'datasource'],
          reason:
            '客户说“我们用工作流调用监管平台接口上报本周的 UDI 数据”，执行记录返回 SIGN_VERIFY_FAILED 且自动重试三次仍失败，今早刚在监管平台换过证书，属于工作流对接外部接口的故障；这项“不能延期”的定期监管报送已中断且无明显替代办法，故定为高。',
          model: 'deepseek/deepseek-flash',
          skillVersion: 'v5',
        },
      ],
      // What a real run of the shipped investigation skill wrote on a ticket of these same words as it came in
      // (deepseek-flash, 2026-11-21, skill v3): before any colleague had answered, so it knows nothing of the notes
      // above, which then bear it out. The run was made on a copy of this ticket beside it; the line of its note that
      // named that copy and this ticket as related is replaced by what the story holds, no other ticket about it.
      investigation: {
        at: 0.012,
        summary:
          '工作流上报 UDI 追溯数据时返回 SIGN_VERIFY_FAILED，自动重试三次均失败，客户今早刚更换过监管平台证书；客户要求下班前报送，目前无人接手，根因未定位。',
        avoid: [
          '不要再向客户索要错误码、重试次数或更换证书的时间，这些他们已经提供。',
          '不要承诺今天下班前修复或报送成功，也不要把客户说的“不能延期”当成我们承诺的时限。',
          '不要把 GitHub 上定时任务重复触发等无关问题当成本次故障的原因，也不要建议靠升级版本解决签名问题。',
          '不要在未确认前让客户回滚或重新签发证书。',
        ],
        note: [
          '### 摘要与状态',
          '客户用工作流调用监管平台接口上报本周 UDI 追溯数据，执行记录只返回 `SIGN_VERIFY_FAILED`，自动重试三次结果相同。昨天正常，今早客户在监管平台更换过证书，是否因此导致尚未验证。客户称这是监管定期报送、不能延期，需在今天下班前报送（客户没有给出具体时点）。目前无人回复，根因未定位；客户的产品版本与授权版本（社区/专业/企业）未知，这会影响支持时效的判断。',
          '',
          '### 已做的事',
          '客户已做：昨天同一工作流正常；今早更换过监管平台证书；工作流自动重试三次，均返回同一错误码。团队和关联任务：暂无动作，也没有关联任务。',
          '',
          '### 相关信息',
          '- 同公司近 7 天没有同一问题的其他工单。',
          '- 知识库中无相关文章；没有关联任务，也没有外部 issue 记录可用。',
          '- GitHub：客户未提供版本，按默认分支阅读；未发现与签名校验失败相关的 issue、PR、发布说明或代码。',
          '- 未检查的来源：tasks、externalIssues，原因均为无关联任务（noLinkedTask）。',
          '',
          '### 建议下一步',
          '1. 先核对今早更换的证书：确认监管平台是否更换了签名算法或证书序列号，工作流中配置的证书与私钥是否同步更新并已生效；同时请客户提供报文的签名方式和错误返回的原文。',
          '2. 向监管平台确认 SIGN_VERIFY_FAILED 的判定条件（证书绑定、时间戳、算法），并用同一证书对报文做一次本地签名校验，以尝试复现。',
          '3. 不承诺修复或报送时间；若确认是平台侧证书或绑定问题，走监管平台渠道处理。',
        ].join('\n'),
        sources: [
          { source: 'ticket', status: 'checked' },
          { source: 'companyTickets', status: 'checked' },
          { source: 'knowledge', status: 'checked', count: 0 },
          { source: 'tasks', status: 'skipped', reason: 'noLinkedTask' },
          {
            source: 'externalIssues',
            status: 'skipped',
            reason: 'noLinkedTask',
          },
          { source: 'githubIssues', status: 'checked', count: 2 },
          { source: 'codeAndReleases', status: 'checked', count: 4 },
        ],
        model: 'deepseek/deepseek-flash',
        skillVersion: 'v3',
      },
    },
    {
      key: 'firmwareSchedule',
      company: 'kangrui',
      contact: 'sunli',
      title: '质量系统要升级到最新的 Core 版本，希望排在周末停产窗口内完成',
      description:
        '这次版本带安全修复，我们要跟上。升级期间系统要停服，只能放在不生产的时间做，需要你们的工程师远程配合。',
      priority: 'high',
      source: 'manual',
      tags: ['deploy'],
      owner: 'agentA',
      createdBy: 'agentA',
      createdHoursAgo: 20,
      steps: [
        {
          at: 0.5,
          kind: 'customer',
          text: '周六上午我们停产，窗口最好在 12 点前结束。',
        },
        {
          at: 1,
          kind: 'note',
          text: '已电话回复：孙工您好，已为您预约本周六上午的升级窗口，工程师远程协助，预计两小时，出问题可以回滚。',
        },
        { at: 1.2, kind: 'customer', text: '升级前需要我们做备份吗？' },
        {
          at: 1.3,
          kind: 'note',
          text: '已电话回复：需要，请周五下班前按官方部署文档做一次完整备份（数据库、上传文件和 config.yml），工程师升级前会再核对一次。',
        },
        { at: 1.5, kind: 'pause', substatus: 'scheduled', untilHours: 30 },
        {
          at: 6,
          kind: 'note',
          text: '已核对目标版本的发布说明和回滚方案，周六 8 点开始操作。',
        },
      ],
    },
    {
      key: 'auditExport',
      company: 'kangrui',
      contact: 'zhaoxue',
      title: '内审需要导出一年内的审计日志，页面上逐页翻不过来',
      description:
        '内审组要检查一年内所有关键数据的修改记录。审计日志在页面上只能逐页看，想按时间段导出成文件交给审计。',
      priority: 'low',
      source: 'discord',
      group: 'kangruiDiscord',
      tags: ['feature'],
      owner: null,
      createdBy: 'agentA',
      createdHoursAgo: 220,
      steps: [
        { at: 1, by: 'supervisor', kind: 'assign', to: 'agentA' },
        {
          at: 3,
          kind: 'reply',
          text: '赵经理您好，审计日志可以先按时间段筛选再导出。一年的量比较大，我们建议按季度分四次导出，需要的话我们远程协助。',
        },
        {
          at: 4,
          kind: 'note',
          text: '客户希望能一次导出全年，已登记为功能建议。',
        },
        {
          at: 20,
          kind: 'customer',
          text: '先导出去年 7 月到现在的就好，格式用 Excel，谢谢。',
        },
        {
          at: 22,
          kind: 'reply',
          text: '好的，我们约个时间远程协助，导出后在这里回复您。',
        },
        { at: 23, kind: 'customer', text: '明天上午可以吗？' },
        { at: 24, kind: 'reply', text: '可以，明天上午 10 点。' },
        {
          at: 40,
          kind: 'customer',
          text: '文件导出来了。内审下周一开始，能不能再带上操作人的部门？',
        },
        {
          at: 41,
          kind: 'reply',
          text: '可以，在导出字段里勾上操作人的关联字段“部门”即可，已帮您重新导出。',
        },
        { at: 45, kind: 'customer', text: '内审要的都有了，谢谢。' },
        { at: 45.5, kind: 'complete' },
      ],
    },
    {
      key: 'complianceReport',
      company: 'kangrui',
      contact: 'zhaoxue',
      title: '按服务协议申请提供第三季度的系统巡检报告',
      description:
        '这是服务协议约定的季度交付内容，我们要归档并提交给质量部门。麻烦告知大概什么时候能出。',
      priority: 'normal',
      source: 'portal',
      tags: [],
      owner: null,
      createdBy: 'agentA',
      createdHoursAgo: 260,
      steps: [
        { at: 1, kind: 'assign', to: 'admin' },
        {
          at: 2,
          kind: 'reply',
          text: '赵经理您好，巡检已经安排，预计明天下午出报告。',
        },
        { at: 3, kind: 'customer', text: '报告需要盖章版，能一起提供吗？' },
        {
          at: 4,
          kind: 'reply',
          text: '可以，电子章版本会和报告一起发送，纸质版另外邮寄。',
        },
        { at: 20, kind: 'note', text: '巡检项已全部完成，报告交法务盖章。' },
        { at: 20.1, kind: 'participants', add: ['supervisor'] },
        {
          at: 30,
          kind: 'reply',
          text: '第三季度巡检报告已发送到您的邮箱，共发现两项低风险建议，均已附处理方案。',
        },
        {
          at: 31,
          kind: 'customer',
          text: '收到了。第二项建议里的审计日志留存周期，改成 180 天够吗？',
        },
        {
          at: 33,
          kind: 'reply',
          text: '180 天满足当前要求，建议同时定期把日志导出归档。需要的话我们可以远程帮您配置。',
        },
        { at: 40, kind: 'customerResolved' },
      ],
    },
    {
      key: 'ldapDisabled',
      company: 'kangrui',
      contact: 'zhaoxue',
      title: 'LDAP 同步后，已经离职的员工账号还能登录',
      description:
        '我们用 LDAP 登录，离职员工在目录里已经删除了，但他们在系统里的账号还在，内审发现有一个还能用旧会话访问。',
      priority: 'high',
      source: 'portal',
      tags: ['auth'],
      owner: null,
      createdBy: 'agentA',
      createdHoursAgo: 600,
      steps: [
        { at: 0.5, kind: 'assign', to: 'agentA' },
        {
          at: 1,
          kind: 'reply',
          text: '赵经理您好，目录里删除用户不会自动禁用系统里的账号，已登录的会话也会持续到过期。建议先在用户管理里禁用这些账号，会话会随之失效。',
        },
        {
          at: 2,
          kind: 'customer',
          text: '禁用了。以后有没有办法离职就自动禁用？',
        },
        {
          at: 3,
          kind: 'reply',
          text: '可以加一个定时任务，定期对比目录和系统里的账号，把目录里已不存在的账号自动停用，我们把做法发给您。',
        },
        {
          at: 20,
          kind: 'customer',
          text: '配置好了，测试的离职账号已经被自动禁用。',
        },
        { at: 20.5, kind: 'complete' },
      ],
    },
    {
      key: 'printTemplate',
      company: 'kangrui',
      contact: 'zhaoxue',
      title: '批记录的打印模板里，明细表格只打印出第一行',
      description:
        '我们用模板打印生成批记录，主表信息都对，但下面的物料明细只有第一行，其余的行都没有出来。',
      priority: 'low',
      source: 'portal',
      tags: ['plugin'],
      owner: null,
      createdBy: 'agentA',
      createdHoursAgo: 950,
      steps: [
        { at: 1, kind: 'assign', to: 'agentA' },
        {
          at: 2,
          kind: 'reply',
          text: '赵经理您好，麻烦把模板文件发给我们看一下。',
        },
        { at: 4, kind: 'customer', text: '模板已发到您邮箱。' },
        {
          at: 5,
          kind: 'reply',
          text: '模板里明细表格那一行没有写循环标记，所以只取了第一条。已在模板里加上循环，发回给您，重新上传即可。',
        },
        { at: 6, kind: 'customer', text: '重新上传后明细全部打出来了。' },
        { at: 6.5, kind: 'complete' },
      ],
    },
    // xinghe: its support term lapsed, so its tickets follow it as expired.
    {
      key: 'posPrice',
      company: 'xinghe',
      contact: 'yangfan',
      service: 'standard',
      title: '总部调价后约三成门店的收银系统仍按旧价格结算，需要尽快恢复',
      description:
        '昨晚总部在系统里发布了新价目表，靠“价目表变更后推送门店”的工作流下发到门店收银。今天开门后发现部分门店的小票还是旧价格，收银员只能手工改价，结账越来越慢。',
      priority: 'urgent',
      source: 'slack',
      group: 'xingheSlack',
      tags: ['workflow', 'outage'],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 48,
      steps: [
        { at: 0.25, kind: 'assign', to: 'agentB' },
        {
          at: 0.5,
          kind: 'reply',
          chat: 'failed',
          text: '杨工您好，已收到，正在查这条工作流昨晚的执行记录。',
        },
        {
          at: 1,
          kind: 'note',
          text: '有一批执行因门店接口超时失败，已协助客户在执行记录里重新执行。',
        },
        {
          at: 2,
          kind: 'customer',
          text: '大概 120 家门店受影响，今天有顾客投诉多收钱了。',
        },
        {
          at: 3,
          kind: 'reply',
          text: '明白，重新执行完成前建议门店按小票人工核对。多收的订单可以在订单表里按时间筛选后导出给财务。',
        },
        {
          at: 6,
          kind: 'customer',
          text: '大部分门店恢复了，还有 5 家不对，附上门店标识和受影响门店清单。',
          attachments: [
            { kind: 'logo', name: 'store-logo.png' },
            {
              kind: 'text',
              name: 'affected-stores.csv',
              mimeType: 'text/csv',
              text: 'store,priceGroup,status\nSH-001,summer,missing\nSH-002,summer,missing\nSH-003,summer,missing\nSH-004,summer,missing\nSH-005,summer,missing\n',
            },
          ],
        },
        {
          at: 7,
          kind: 'reply',
          text: '这 5 家门店在门店表里登记的还是旧的接口地址，已协助更正并重新推送，请再确认一下。',
        },
        {
          at: 8,
          kind: 'note',
          text: '已协助客户导出多收订单清单 37 笔，发给客户财务。',
        },
        { at: 9, kind: 'customer', text: '这 5 家也恢复了，谢谢。' },
        {
          at: 9.5,
          kind: 'reply',
          text: '好的，我们观察到今晚，没有问题就先完成这张工单。',
        },
        { at: 10, kind: 'complete' },
        {
          at: 29.9,
          kind: 'customer',
          text: '今天早上又有两家门店价格不对，问题好像又出现了。',
        },
        { at: 30, kind: 'reopen' },
        { at: 30.5, kind: 'participants', add: ['supervisor'] },
        {
          at: 31,
          kind: 'reply',
          text: '抱歉给您带来不便，我们重新开启了这张工单，正在查这两家门店的推送记录。',
        },
        {
          at: 33,
          kind: 'customer',
          text: '这两家是上周新开的门店，会不会和这个有关？',
        },
        {
          at: 34,
          kind: 'reply',
          text: '很可能有关，这两家门店没有关联价格组，流程里的条件把它们过滤掉了，我们正在协助补齐，下午给您结果。',
        },
        {
          at: 40,
          kind: 'note',
          text: '客户的开店表单没有要求选择价格组，建议把价格组设为必填，已发给客户确认。',
        },
      ],
    },
    {
      key: 'pointsRule',
      company: 'xinghe',
      contact: 'hejing',
      service: 'standard',
      title: '想把会员积分到期提醒从每天一次改成每周一次，请问在哪里改',
      description:
        '积分到期提醒是之前请实施方配的定时任务，现在每天都发，会员觉得打扰。运营在后台没找到修改的地方。',
      priority: 'low',
      source: 'manual',
      tags: ['workflow'],
      owner: 'agentB',
      createdBy: 'agentB',
      createdHoursAgo: 240,
      steps: [
        {
          at: 1,
          kind: 'customer',
          text: '修改以后，已经在排队的提醒会受影响吗？',
        },
        { at: 3, kind: 'customer', text: '还有，提醒邮件的内容能不能改？' },
        {
          at: 5,
          kind: 'note',
          text: '已电话回复：何经理您好，定时任务的周期写在应用代码里，后台没有修改入口。请实施方把这条定时任务的计划改为每周，部署后生效，只影响之后的触发；邮件内容也在代码里改。需要我们协助对接实施方吗？',
        },
        { at: 5.1, kind: 'pause', substatus: 'waitingCustomer' },
        { at: 100, kind: 'note', text: '电话回访未接通，已留言。' },
        { at: 200, kind: 'note', text: '客户一周未回复，按流程关闭。' },
        { at: 200.1, kind: 'complete', substatus: 'closed' },
      ],
    },
    {
      key: 'scopeAfterExpiry',
      company: 'xinghe',
      contact: 'hejing',
      service: 'standard',
      title: '升级与技术支持已到期，续购还在走流程，这段时间出问题还能处理吗',
      description:
        '一年的升级与技术支持已经到期半个月，续购卡在我们财务走流程。系统还在正常跑，想先确认这期间你们能不能继续支持，是否另外收费。',
      priority: 'normal',
      source: 'portal',
      tags: ['license'],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 6,
      steps: [
        { at: 0.5, kind: 'assign', to: 'agentB' },
        {
          at: 1,
          kind: 'reply',
          text: '何经理您好，授权本身不会过期，系统可以继续正常使用。支持方面我们先按单次支持为您处理，同时申请续购期间的支持安排，有结论后第一时间告知。',
        },
        {
          at: 1.2,
          kind: 'customer',
          text: '好的。今天有个图表区块加载不出来，这种情况也能处理吗？',
        },
        {
          at: 1.4,
          kind: 'reply',
          text: '可以，这个问题我们先处理。请把页面地址和报错截图发给我们。',
        },
        { at: 1.5, kind: 'note', text: '已提交超范围支持审批，等待主管意见。' },
        { at: 1.55, kind: 'participants', add: ['supervisor'] },
        {
          at: 3,
          kind: 'customer',
          text: '截图已发。续购合同财务说这周能走完。',
        },
        {
          at: 3.5,
          kind: 'reply',
          text: '收到，图表问题已定位，是筛选条件引用了已删除的字段，今天内帮您改好。续购完成后支持会照常恢复。',
        },
        {
          at: 4.5,
          kind: 'note',
          text: '主管未批准免费支持：续购期内按单次支持收费处理，需先和客户确认续购时间。',
        },
      ],
    },
    {
      key: 'storageSwitch',
      company: 'xinghe',
      contact: 'yangfan',
      title: '附件存储从本地改成 S3 兼容存储后，以前上传的附件打不开了',
      description:
        '为了节省服务器磁盘，我们把文件存储改成了对象存储，新上传的附件都正常，但之前的商品图片和合同附件都显示不出来。',
      priority: 'high',
      source: 'slack',
      group: 'xingheSlack',
      tags: ['deploy'],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 400,
      steps: [
        { at: 1, kind: 'assign', to: 'agentB' },
        {
          at: 2,
          kind: 'reply',
          text: '杨工您好，请问切换时是把原来的本地存储删掉了，还是新建了一个存储并设为默认？',
        },
        {
          at: 3,
          kind: 'customer',
          text: '把本地存储删掉了，新建了对象存储设为默认。',
        },
        {
          at: 4,
          kind: 'reply',
          text: '已有附件记录的是原来的存储，删掉后就找不到文件了。请先把本地存储按原来的配置加回来，旧附件就能打开；新附件会继续存到对象存储。',
        },
        { at: 6, kind: 'customer', text: '加回来以后旧附件都能打开了，谢谢。' },
        { at: 6.5, kind: 'complete' },
      ],
    },
    {
      key: 'storeScope',
      company: 'xinghe',
      contact: 'hejing',
      title: '店长角色能看到其他门店的销售数据，想限制只看本店',
      description:
        '店长现在打开销售报表能看到全部 120 家门店的数据，总部希望店长只能看自己门店的。',
      priority: 'normal',
      source: 'portal',
      tags: ['permission'],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 760,
      steps: [
        { at: 1, kind: 'assign', to: 'agentB' },
        {
          at: 3,
          kind: 'reply',
          text: '何经理您好，可以让贵司的 Agent 在代码里定义一个“本店记录”的数据范围，再在「角色与权限」里给“店长”查看销售数据的操作选上它。',
        },
        { at: 5, kind: 'customer', text: '用户表里没有门店字段，要先加吗？' },
        {
          at: 6,
          kind: 'reply',
          text: '是的，先让 Agent 通过迁移给用户加一个关联门店的字段，管理员给店长填好门店，“本店记录”就按这个字段判断。',
        },
        { at: 20, kind: 'customer', text: '配置好了，店长现在只能看到本店。' },
        { at: 20.5, kind: 'complete' },
      ],
    },
    // qingshi.
    {
      key: 'peakTimeout',
      company: 'qingshi',
      contact: 'liuyang',
      title: '开学第一周选课高峰，选课页面频繁超时，学生反馈很多',
      description:
        '上午选课一开放，页面要么转很久，要么直接报超时，学生只能反复刷新。我们是 Docker 单机部署，这一周是选课最集中的时候，等不到下周。',
      priority: 'high',
      source: 'portal',
      tags: ['performance'],
      owner: null,
      createdBy: 'agentA',
      createdHoursAgo: 8,
      steps: [
        { at: 0.4, kind: 'assign', to: 'admin' },
        {
          at: 0.8,
          kind: 'reply',
          text: '刘老师您好，建议先把应用容器的 CPU 和内存调高，我们同时评估扩容方案，今晚 8 点前给您结论。',
        },
        {
          at: 2,
          kind: 'customer',
          text: '调高以后好一些了，但午休时段还是有超时。',
        },
        {
          at: 2.5,
          kind: 'reply',
          text: '午休是第二个高峰，请把数据库连接池也调大一档，再继续观察。',
        },
        {
          at: 4,
          kind: 'note',
          text: '数据库连接数接近上限，单机扛不住，建议加数据库只读副本，并评估多实例部署。',
        },
        { at: 4.1, kind: 'participants', add: ['agentB'] },
        {
          at: 6,
          kind: 'customer',
          text: '有家长开始投诉了，今晚能给出结论吗？',
        },
        {
          at: 6.5,
          kind: 'reply',
          text: '可以，今晚 8 点前给您扩容方案和时间，明早选课前完成。',
        },
      ],
    },
    // A how-to the help center answers, unassigned.
    {
      key: 'parentPush',
      company: 'qingshi',
      contact: 'huanglei',
      title:
        '昨晚升级后我们自己写的插件报错了，想先回滚到升级前的版本，怎么操作？',
      description:
        '我们是 Docker 部署的，昨晚用升级了 Core 的源码构建了新镜像换上，今天发现自研的成绩单打印插件报错。想先回滚，等插件改好再升级。',
      priority: 'normal',
      source: 'portal',
      tags: ['deploy', 'plugin'],
      owner: null,
      createdBy: 'supervisor',
      createdHoursAgo: 2,
      steps: [
        {
          at: 0.5,
          kind: 'customer',
          text: '升级前我们按文档停机备份了部署目录，config.yml、storage 和 compose 文件都在，旧镜像也留着。',
        },
        {
          at: 0.8,
          kind: 'note',
          text: '官方文档《使用 Docker 部署》的“回退时的数据处理”讲了回滚：换回旧镜像不会撤销迁移，旧版不兼容时要连同数据库、文件和 config.yml 一起恢复升级前的备份。',
        },
        {
          at: 1.5,
          kind: 'customer',
          text: '回滚的话，今天上午老师们新录入的数据会丢吗？',
        },
      ],
    },
    {
      key: 'teacherReset',
      company: 'qingshi',
      contact: 'huanglei',
      title: '新学期有 60 位教师需要批量重置初始密码，请协助处理',
      description:
        '名单已按模板整理好，都是这学期重新分配账号的老师。希望开学前处理完，初始密码请直接发给老师本人。',
      priority: 'normal',
      source: 'feishu',
      group: 'qingshiSupport',
      tags: ['auth'],
      owner: null,
      createdBy: 'agentA',
      createdHoursAgo: 300,
      steps: [
        { at: 1, kind: 'assign', to: 'admin' },
        {
          at: 2,
          kind: 'reply',
          text: '黄老师您好，已远程协助按名单批量重置，初始密码已通过邮件发给各位老师，首次登录需修改。',
        },
        {
          at: 2.5,
          kind: 'customer',
          text: '有 3 位老师说没收到邮件，名单私信发您了。',
        },
        {
          at: 3,
          kind: 'reply',
          text: '这 3 位的邮箱在用户信息里填错了，已更正并重新发送，请他们查收。',
        },
        { at: 3.5, kind: 'customer', text: '都收到了，谢谢。' },
        { at: 4, kind: 'complete' },
      ],
    },
    {
      key: 'campusIsolation',
      company: 'qingshi',
      contact: 'liuyang',
      title: '三个校区的数据想彼此隔离，有什么推荐做法',
      description:
        '我们有三个校区，排课和学生数据都在一个应用里。校区教务只应该看到本校区的数据，有没有现成的做法？',
      priority: 'low',
      source: 'portal',
      tags: ['permission'],
      owner: null,
      createdBy: 'agentA',
      createdHoursAgo: 520,
      steps: [
        { at: 1, kind: 'assign', to: 'agentA' },
        {
          at: 2,
          kind: 'reply',
          text: '刘老师您好，同一个应用里可以用角色的数据范围按校区隔离；如果要完全独立的应用和数据库，需要企业版的多租户架构，具体以官网为准。',
        },
        {
          at: 4,
          kind: 'customer',
          text: '先用数据范围就够了，每个校区一个角色吗？',
        },
        {
          at: 5,
          kind: 'reply',
          text: '一个“校区教务”角色就够：让 Agent 定义一个“本校区记录”的数据范围，在「角色与权限」里给这个角色的各个操作选上，用户上维护所属校区即可。',
        },
        {
          at: 8,
          kind: 'customer',
          text: '配好了，三个校区的教务都只能看到自己的。',
        },
        { at: 8.5, kind: 'complete' },
      ],
    },
    {
      key: 'smtpAuth',
      company: 'qingshi',
      contact: 'huanglei',
      title: '流程里的邮件通知发不出去，提示 SMTP 认证失败',
      description:
        '我们配了一个工作流，在调课时给老师发邮件，通知记录里邮件一直发送失败，提示 SMTP 认证失败，账号密码确认过是对的。',
      priority: 'normal',
      source: 'feishu',
      group: 'qingshiSupport',
      tags: ['workflow'],
      owner: null,
      createdBy: 'agentA',
      createdHoursAgo: 700,
      steps: [
        { at: 1, kind: 'assign', to: 'agentA' },
        {
          at: 2,
          kind: 'reply',
          text: '黄老师您好，学校的邮箱是否开启了“客户端授权码”？开启后 SMTP 要填授权码，不能填登录密码。',
        },
        {
          at: 3,
          kind: 'customer',
          text: '开了，我去邮箱设置里生成一个授权码试试。',
        },
        { at: 4, kind: 'customer', text: '换成授权码以后发出去了，谢谢。' },
        { at: 4.5, kind: 'complete' },
      ],
    },
    // dingxin, the implementation partner. Its primary contact follows one of each state a customer can find their ticket in; most of
    // theirs are a week or more old, so their usual week is busy too and this one reads as ordinary.
    {
      key: 'apiQuota',
      company: 'dingxin',
      contact: 'gaofeng',
      title: '客户项目要采购专业版，申请合作伙伴价，客户下周要定预算',
      description:
        '我们给华南一家制造企业交付的项目要上专业版，客户下周开预算会。想了解合作伙伴采购有什么价格政策、要走什么流程。',
      priority: 'high',
      source: 'portal',
      tags: ['license'],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 52,
      steps: [
        { at: 0.5, kind: 'assign', to: 'agentB' },
        {
          at: 1,
          kind: 'reply',
          text: '高总您好，合作伙伴采购可以申请合作伙伴价，我们先确认项目信息，再给您方案。',
        },
        {
          at: 4,
          kind: 'customer',
          text: '客户下周就要上会，能否先给个参考价？正式报价可以后谈。',
        },
        {
          at: 5,
          kind: 'reply',
          text: '参考价可以先按官网的专业版价格报，合作伙伴折扣走审批，今天提交。',
        },
        { at: 6, kind: 'note', text: '合作伙伴折扣需主管审批，已提交。' },
        { at: 6.05, kind: 'participants', add: ['supervisor'] },
        {
          at: 7,
          kind: 'customer',
          text: '好的，我们先按这个报。正式报价大概什么时候有？',
        },
        { at: 8, kind: 'reply', text: '主管审批后就能给您，预计两个工作日。' },
        {
          at: 30,
          kind: 'customer',
          text: '客户的预算会通过了，希望本月内签约。',
        },
        { at: 31, kind: 'reply', text: '好的，我们按本月签约准备合同。' },
        { at: 32, kind: 'note', text: '审批还在主管处，已提醒。' },
      ],
    },
    {
      key: 'sandboxCert',
      company: 'dingxin',
      contact: 'xunan',
      title: '合作伙伴演示环境的 HTTPS 证书今天过期，给客户的演示全部中断',
      description:
        '从今天上午开始，打开合作伙伴演示环境都提示证书错误，我们这边没有做过任何改动。下午约了客户看演示，现在完全进行不下去。',
      priority: 'urgent',
      source: 'portal',
      tags: ['outage'],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 190,
      steps: [
        { at: 0.15, kind: 'assign', to: 'agentB' },
        {
          at: 0.3,
          kind: 'reply',
          text: '徐工您好，证书已在更新，预计 20 分钟内恢复。',
        },
        {
          at: 0.5,
          kind: 'customer',
          text: '客户已经在会议室等了，还需要多久？',
        },
        {
          at: 0.7,
          kind: 'reply',
          text: '新证书已签发，正在部署，大约还要 10 分钟。',
        },
        {
          at: 1,
          kind: 'reply',
          text: '证书已更新，演示环境已恢复。我们会配置自动续期，避免再次发生。',
        },
        { at: 1.2, kind: 'customer', text: '确认可以打开了，谢谢。' },
        {
          at: 1.5,
          kind: 'reply',
          text: '不客气，自动续期配置好之后我们会再告知您。',
        },
        { at: 2, kind: 'complete' },
      ],
    },
    {
      key: 'partnerField',
      company: 'dingxin',
      contact: 'gaofeng',
      title: '合作伙伴后台的客户资料希望增加“所属行业”和“实施阶段”两个字段',
      description:
        '我们的顾问按行业和实施进度跟进客户，现在只能另外维护一张表，希望能直接在合作伙伴后台里填写和查看。',
      priority: 'low',
      source: 'portal',
      tags: ['feature'],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 200,
      steps: [
        { at: 1, kind: 'assign', to: 'agentB' },
        {
          at: 2,
          kind: 'customer',
          text: '这个需求有排期吗？我们的项目经理在等。',
        },
        {
          at: 6,
          kind: 'reply',
          text: '高总您好，这两个字段已排入合作伙伴后台的下个版本，发布时间确定后通知您。',
        },
        {
          at: 6.4,
          kind: 'customer',
          text: '实施阶段的选项能不能自定义？每个客户不太一样。',
        },
        {
          at: 6.6,
          kind: 'reply',
          text: '可以自定义，发布后在字段设置里维护选项。',
        },
        {
          at: 7,
          kind: 'note',
          text: '合作伙伴后台团队确认在下个版本中提供，发布后再回访。',
        },
        { at: 7.1, kind: 'pause', substatus: 'scheduled', untilHours: 72 },
        {
          at: 30,
          kind: 'note',
          text: '新版本提测通过，字段和选项配置都正常，发布日期定在本周五。',
        },
      ],
    },
    // Its first reply came late, which its timer keeps; that is over, so the ticket is not overdue for it.
    {
      key: 'webhookRetry',
      company: 'dingxin',
      contact: 'gaofeng',
      title: '工作流调用客户接口失败后没有重试，漏推了几笔数据',
      description:
        '我们给客户做的工作流在订单审批通过后，调用接口推送到客户的财务系统。财务系统短暂重启那段时间的推送全部失败，之后也没有重试。想确认是配置问题还是重试没有生效。',
      priority: 'normal',
      source: 'portal',
      tags: ['workflow'],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 30,
      steps: [
        { at: 0.5, kind: 'assign', to: 'agentB' },
        { at: 1, kind: 'customer', text: '有人在看吗？这个问题影响客户对账。' },
        {
          at: 3,
          kind: 'customer',
          text: '客户今天下午要出对账结果，麻烦尽快回复。',
        },
        {
          at: 4,
          kind: 'reply',
          text: '高总您好，抱歉回复晚了。我们确认是推送这一步的自动处理没有配置失败重试，漏掉的执行可以在流程管理的执行记录里筛出来重新执行。',
        },
        { at: 6, kind: 'customer', text: '漏掉的大概有多少？我们要评估影响。' },
        {
          at: 7,
          kind: 'reply',
          text: '初步统计 46 条执行失败，明细今晚发给您，确认后统一重新执行。',
        },
        {
          at: 10,
          kind: 'note',
          text: '这条工作流是从 NocoBase 2 重新开发到 3 的，重做时漏了原来的重试设置，已建任务补上重试并补推。',
        },
        {
          at: 20,
          kind: 'customer',
          text: '明细收到了，和我们这边对得上，什么时候重新执行？',
        },
        {
          at: 21,
          kind: 'reply',
          text: '今晚 10 点统一重新执行，完成后我们再核对一次。',
        },
      ],
    },
    {
      key: 'oauthDocMissing',
      company: 'dingxin',
      contact: 'gaofeng',
      title: '文档站的“OIDC 登录”页面打不开，客户的开发在等这份资料',
      description:
        '从文档站点“OIDC 登录”会跳到 404 页面，换浏览器也一样。客户那边今天要开始对接他们的统一身份平台，能不能先单独发一份给我们？',
      priority: 'high',
      source: 'portal',
      tags: ['auth'],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 1.5,
      steps: [
        {
          at: 0.2,
          kind: 'customer',
          text: '补充一下：文档首页能打开，只有“OIDC 登录”这一篇是 404。',
        },
        {
          at: 0.6,
          kind: 'customer',
          text: '客户问能不能先给一份 PDF，不用等网站修好。',
        },
        {
          at: 1,
          kind: 'customer',
          text: '客户下午 3 点开对接会，会前拿到就可以。',
        },
      ],
    },
    {
      key: 'callbackSignature',
      company: 'dingxin',
      contact: 'gaofeng',
      title: '用 API Key 调用 HTTP API 一直返回 401，按文档配置了还是不行',
      description:
        '我们给客户的 ERP 建了一个 API Key，ERP 调用接口时每次都返回 401。用同一个 Key 在接口文档页面里调试是正常的，现在只能先让客户手工导入，上线前必须解决。',
      priority: 'normal',
      source: 'portal',
      tags: ['auth', 'datasource'],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 28,
      steps: [
        { at: 1, kind: 'assign', to: 'agentB' },
        {
          at: 2,
          kind: 'reply',
          text: '高总您好，麻烦提供一条失败请求的请求头（密钥隐去后几位）和时间，我们对照日志看一下。',
        },
        {
          at: 5,
          kind: 'customer',
          text: '请求已经发到客户成功的邮箱了，今天上午 10 点左右的那几条都是。',
        },
        {
          at: 8,
          kind: 'reply',
          text: '收到了，请求头的值没有问题。还需要 ERP 发请求的代码片段，确认一下请求头的名称是不是 x-api-key，以及这个 Key 是哪个用户创建的、有没有设范围。',
        },
        { at: 8.1, kind: 'pause', substatus: 'waitingCustomer' },
      ],
    },
    // Waits on an R&D task whose notes say the fix shipped: completing the task drafts the follow-up.
    {
      key: 'batchQueryDuplicates',
      company: 'dingxin',
      contact: 'gaofeng',
      title:
        '通过 HTTP API 分页拉取订单时偶尔返回重复记录，客户对账时多算了几笔',
      description:
        '翻页拉取订单列表时，同一条记录偶尔会在相邻两页各出现一次，客户月底对账才发现。想确认是我们的调用方式问题还是接口的问题。',
      priority: 'high',
      source: 'portal',
      tags: ['datasource'],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 240,
      steps: [
        { at: 1, kind: 'assign', to: 'agentB' },
        {
          at: 3,
          kind: 'reply',
          text: '高总您好，我们已经复现了，正在定位。这段时间对账可以先按订单 ID 去重。',
        },
        {
          at: 6,
          kind: 'note',
          text: '列表接口按创建时间排序，同一秒写入的记录顺序不固定，翻页时会重复或遗漏。已提给研发，修复要等补丁排期。',
        },
        {
          at: 7,
          kind: 'reply',
          text: '原因找到了，是接口分页排序的问题，研发正在安排修复，排期确定后第一时间告诉您。',
        },
        {
          at: 100,
          kind: 'customer',
          text: '修复排期定了吗？客户下个月还要对账。',
        },
        {
          at: 101,
          kind: 'reply',
          text: '已排进下一个补丁版本，发布后我们会第一时间通知您。',
        },
      ],
    },
    {
      key: 'ipAllowlist',
      company: 'dingxin',
      contact: 'gaofeng',
      title: '客户的内网环境不能联网，企业版的商业插件怎么装进去',
      description:
        '这个客户的生产环境在隔离网里，访问不了商业插件的私有仓库。想确认离线环境怎么装商业插件，需要我们提供什么信息。',
      priority: 'normal',
      source: 'portal',
      tags: ['license'],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 200,
      steps: [
        { at: 1, kind: 'assign', to: 'agentB' },
        {
          at: 3,
          kind: 'reply',
          text: '高总您好，商业插件不用在内网下载：在能联网的构建机上用我们开通的私有仓库令牌安装，构建成镜像后用 docker save 导出，拷进内网 docker load 即可。请告诉我们客户服务器的 CPU 架构。',
        },
        {
          at: 5,
          kind: 'customer',
          text: '按 x64 构建的镜像已经导进去了，但容器起不来，日志提示架构不匹配，客户的服务器上周换成了 ARM 的。',
        },
        {
          at: 30,
          kind: 'reply',
          text: '镜像要按服务器平台构建，换成 ARM64 后用 --platform linux/arm64 重新构建一次，再导入试一下。',
        },
        {
          at: 98,
          kind: 'customer',
          text: '客户机房这周才放我们进去，刚试过，应用起来了，商业插件也能用。',
        },
        {
          at: 99,
          kind: 'reply',
          text: '好的，这张工单先完成，有问题随时回复。',
        },
        { at: 99.1, kind: 'complete' },
      ],
    },
    {
      key: 'sdkLargeUpload',
      company: 'dingxin',
      contact: 'gaofeng',
      title: '自研插件上传大文件时，服务进程内存一路涨到溢出',
      description:
        '我们给客户写的图纸归档插件，上传超过 500 MB 的文件时，进程内存持续上涨直到崩溃。运行环境是 Node 20，容器内存 2 GB。',
      priority: 'high',
      source: 'portal',
      tags: ['plugin'],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 800,
      steps: [
        { at: 1, kind: 'assign', to: 'agentB' },
        {
          at: 4,
          kind: 'reply',
          text: '高总您好，插件里是把整个文件读进内存再写入存储的，大文件请改为流式读写。存储的配置和读写接口见官方文档“文件存储与驱动”：https://docs.nocobase.com/zh-CN/core/framework/file-storage/',
        },
        { at: 6, kind: 'customer', text: '流式写入支持断点续传吗？' },
        {
          at: 7,
          kind: 'reply',
          text: '框架的存储接口没有统一的断点续传，能不能续传取决于所用的存储驱动。对象存储一般支持分片上传，需要的话可以在插件里单独实现。',
        },
        { at: 30, kind: 'customer', text: '改成流式之后内存稳定了，谢谢。' },
        { at: 48, kind: 'complete' },
      ],
    },
    {
      key: 'tokenLifetime',
      company: 'dingxin',
      contact: 'gaofeng',
      title: '想确认登录令牌和 API Key 的有效期，客户的安全部门在问',
      description:
        '客户的安全评审要求我们说明登录令牌多久过期、API Key 能不能设有效期、能不能主动吊销。文档里没有找到完整的说明。',
      priority: 'low',
      source: 'portal',
      tags: ['auth'],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 200,
      steps: [
        { at: 1, kind: 'assign', to: 'agentB' },
        {
          at: 3,
          kind: 'reply',
          text: '带范围的 API Key 创建时可以设有效期，也可以随时撤销或轮换；登录会话的有效期在应用的认证配置里设置，改动随应用部署生效。需要的话我们可以出一份正式说明。',
        },
        {
          at: 4,
          kind: 'customer',
          text: '删除 Key 之后，正在用它的调用多久失效？',
        },
        { at: 4.5, kind: 'reply', text: '立即失效，下一次调用就会被拒绝。' },
        { at: 5, kind: 'customer', text: '这些够回复客户了，不用再出说明。' },
        { at: 5.1, kind: 'customerResolved' },
      ],
    },
    {
      key: 'trainingSlides',
      company: 'dingxin',
      contact: 'gaofeng',
      title: '上次合作伙伴培训的课件能不能发一份，我们内部想再讲一次',
      description:
        '上个月的合作伙伴培训有几位顾问没赶上，想用课件在内部再讲一次。如果有录屏也可以一起发。',
      priority: 'low',
      source: 'portal',
      tags: [],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 200,
      steps: [
        { at: 2, kind: 'assign', to: 'agentB' },
        { at: 4, kind: 'reply', text: '课件已经发到您的邮箱，录屏还在剪辑。' },
        { at: 30, kind: 'customer', text: '课件收到了，录屏大概什么时候有？' },
        {
          at: 32,
          kind: 'reply',
          text: '录屏剪辑完还要过一遍内容审核，预计下周初给您。',
        },
        {
          at: 90,
          kind: 'reply',
          text: '录屏也发到您的邮箱了，链接 30 天内有效。',
        },
        { at: 90.1, kind: 'complete', substatus: 'closed' },
      ],
    },
    {
      key: 'logExportGap',
      company: 'dingxin',
      contact: 'gaofeng',
      title: '导出的审计日志中间有几天是空的，想查一下原因',
      description:
        '我们给客户导出上个月的审计日志做合规检查，发现有几天完全没有记录，但那几天业务是正常的。',
      priority: 'normal',
      source: 'portal',
      tags: [],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 300,
      steps: [
        { at: 1, kind: 'assign', to: 'agentB' },
        {
          at: 2,
          kind: 'reply',
          text: '高总您好，麻烦告知具体是哪几天，我们核对一下。',
        },
        { at: 3, kind: 'customer', text: '是上个月 12 号到 15 号这四天。' },
        {
          at: 5,
          kind: 'reply',
          text: '这几天的日志在环境里是有的。麻烦再提供导出时选择的筛选条件和时区，我们按同样的条件试一下。',
        },
        { at: 5.1, kind: 'pause', substatus: 'waitingCustomer' },
        { at: 200, kind: 'autoClose' },
      ],
    },
    {
      key: 'importDateCheck',
      company: 'dingxin',
      contact: 'gaofeng',
      title: '合同导入 Excel 时日期字段报“格式不正确”，格式是按模板写的',
      description:
        '给客户导入历史合同时，日期字段报格式不正确，我们填的是导入模板示例里的格式。单条新增时用同样的值没有问题。',
      priority: 'high',
      source: 'portal',
      tags: ['modeling'],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 250,
      steps: [
        { at: 1, kind: 'assign', to: 'agentB' },
        {
          at: 8,
          kind: 'reply',
          text: 'Excel 把这一列存成了文本，导入时校验不通过。把这一列设为日期格式后重新导入即可。',
        },
        { at: 10, kind: 'customer', text: '可以了，导入成功。' },
        { at: 20, kind: 'complete' },
        {
          at: 50,
          kind: 'customer',
          text: '今天导入带时区的日期又报同样的错，问题没有完全解决。',
        },
        { at: 50.1, kind: 'reopen' },
        {
          at: 52,
          kind: 'reply',
          text: '确实，这个导入还不认带时区的写法。导入是贵司应用里实现的，可以让 Agent 在导入时解析带时区的日期；改好之前请先转成不带时区的日期。',
        },
      ],
    },
    {
      key: 'wecomSso',
      company: 'dingxin',
      contact: 'xunan',
      title: '给客户配置企业微信登录，回调地址填完提示 redirect_uri 不合法',
      description:
        '客户要用企业微信登录。按文档在企业微信后台建了应用，登录时一直提示 redirect_uri 参数错误。',
      priority: 'normal',
      source: 'portal',
      tags: ['auth'],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 600,
      steps: [
        { at: 1, kind: 'assign', to: 'agentB' },
        {
          at: 2,
          kind: 'reply',
          text: '徐工您好，企业微信要求回调地址的域名和应用的“可信域名”完全一致，包括子域名和端口，请检查一下。',
        },
        {
          at: 4,
          kind: 'customer',
          text: '可信域名少了子域名，加上以后可以跳转了，但登录后提示账号未绑定。',
        },
        {
          at: 5,
          kind: 'reply',
          text: '还需要在 server/config/auth.ts 的企业微信登录配置里定好首次登录怎么处理：关联已有用户，或者允许自动创建账号。',
        },
        {
          at: 7,
          kind: 'customer',
          text: '改成首次登录自动创建账号，部署后可以登录了，谢谢。',
        },
        { at: 7.5, kind: 'complete' },
      ],
    },
    // haichuan.
    {
      key: 'promoSync',
      company: 'haichuan',
      contact: 'luoting',
      title: '大促开始后订单同步到仓储系统延迟 20 分钟以上，已经出现超卖',
      description:
        '订单是靠工作流同步到仓储系统的。大促开场后，待执行的工作流越积越多，库存数字也跟不上，热门商品最明显。',
      priority: 'urgent',
      source: 'slack',
      group: 'haichuanSlack',
      tags: ['workflow', 'performance'],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 260,
      steps: [
        { at: 0.1, kind: 'assign', to: 'agentB' },
        { at: 0.2, kind: 'reply', text: '罗总您好，已收到，正在紧急处理。' },
        {
          at: 1,
          kind: 'customer',
          text: '目前超卖了 300 多单，客服已经顶不住了。',
        },
        { at: 1.2, kind: 'participants', add: ['supervisor'] },
        {
          at: 1.5,
          kind: 'reply',
          chat: 'inChannel',
          text: '明白，我们正在协助调整。同步恢复前建议暂时调低热门商品的可售库存。',
        },
        {
          at: 2,
          kind: 'note',
          text: '后台任务的并发还是默认值，已协助客户调高并发并加了一个工作进程。',
        },
        {
          at: 4,
          kind: 'reply',
          text: '已调高工作流的执行并发，目前延迟降到 30 秒以内，我们会持续盯到大促结束。',
        },
        {
          at: 5,
          kind: 'customer',
          text: '延迟确实降下来了，热门商品库存恢复了。',
        },
        {
          at: 5.5,
          kind: 'reply',
          text: '好的，我们继续盯着，有波动会第一时间通知您。',
        },
        {
          at: 10,
          kind: 'customer',
          text: '现在稳定了。大促开场时你们的首次响应超过了服务协议的时限，这部分能否给些补偿？',
        },
        {
          at: 10.5,
          kind: 'reply',
          text: '理解，我们已按服务协议提交补偿申请，审批后会通知您具体金额。',
        },
        { at: 12, kind: 'note', text: '大促峰值已过，并发设置保持到明早。' },
        { at: 15, kind: 'customer', text: '补偿申请大概什么时候有结果？' },
        {
          at: 16,
          kind: 'reply',
          text: '申请已经批准，补偿 3000 元会从下次续购的费用中抵扣，明细稍后发到您邮箱。',
        },
        { at: 20, kind: 'complete' },
      ],
    },
    // One of the replies worth reviewing: correct, but curt.
    {
      key: 'messageLoss',
      company: 'haichuan',
      contact: 'xielei',
      title: '客服工作台偶尔收不到新消息的站内信提醒，刷新页面后才出现',
      description:
        '客服说有时候买家发了消息，工作台上没有任何提示，已经有买家抱怨没人回复。',
      priority: 'high',
      source: 'portal',
      tags: ['performance'],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 4.4,
      steps: [
        { at: 0.1, kind: 'assign', to: 'agentB' },
        { at: 0.2, kind: 'customer', text: '今天下午咨询量大的时候特别明显。' },
        { at: 0.5, kind: 'reply', text: '所有人都这样？浏览器版本发来。' },
        {
          at: 0.7,
          kind: 'customer',
          text: '补充一下，刷新之后消息是全的，只是不会自动弹出来。',
        },
        {
          at: 0.8,
          kind: 'reply',
          text: '这个信息很有帮助，说明消息没丢，是实时推送的问题。',
        },
        {
          at: 1,
          kind: 'customer',
          text: '大概有三分之一的人遇到，都是用 Chrome，版本不一样。',
        },
        {
          at: 2,
          kind: 'note',
          text: '实时连接在高峰时有断开，怀疑客户的反向代理没有放开 WebSocket 的超时。',
        },
        {
          at: 3.2,
          kind: 'note',
          text: '代理的空闲超时只有 60 秒，已请客户运维一起看。',
        },
        { at: 3.25, kind: 'participants', add: ['agentA'] },
      ],
    },
    {
      key: 'invoiceTitle',
      company: 'haichuan',
      contact: 'emily',
      language: 'en-US',
      translation: {
        title: '公司名称变更，需要重开上月发票',
        text: '我们已完成公司名称变更，但上月发票还是旧抬头。请告知需要哪些材料，以及如何重开发票。',
      },
      title: 'Reissue last month’s invoice after our company name change',
      description:
        'Our company name has changed, but last month’s invoice still uses the old billing name. What documents do you need to reissue it?',
      priority: 'low',
      source: 'slack',
      group: 'haichuanSlack',
      tags: ['license'],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 26,
      steps: [
        { at: 0.5, kind: 'assign', to: 'agentB' },
        {
          at: 1,
          kind: 'customer',
          text: 'The new company name is already registered. Can you update last month’s invoice directly?',
          translation: '新的公司名称已登记完成，可以直接更新上月发票吗？',
        },
        {
          at: 1.5,
          kind: 'reply',
          text: 'We need to cancel and reissue the original invoice. We will handle that process.',
          original: '原发票需要先作废再重开，这个流程由我们来处理。',
        },
        {
          at: 3,
          kind: 'reply',
          text: 'Hi Emily, please send a scan of the company name change certificate. We will reissue the invoice within three business days of receiving it.',
          original:
            'Emily 你好，请发一份公司名称变更证明的扫描件，我们收到后三个工作日内重开发票。',
        },
        { at: 3.1, kind: 'pause', substatus: 'waitingCustomer' },
        { at: 10, kind: 'note', text: '财务确认收到扫描件后可以当天红冲。' },
      ],
    },
    {
      key: 'refundProcess',
      company: 'haichuan',
      contact: 'handong',
      title: '咨询未参加的开发者培训能否退款，以及流程怎么走',
      description:
        '年初加购了两期开发者培训，因为人员调整一直没有参加。预算调整后想退掉，想了解要走哪些手续。',
      priority: 'normal',
      source: 'manual',
      tags: ['license'],
      owner: 'agentB',
      createdBy: 'agentB',
      createdHoursAgo: 230,
      steps: [
        {
          at: 2,
          kind: 'note',
          text: '已电话回复：韩经理您好，未参加的培训名额可以退款，我们先为您提交申请。',
        },
        { at: 2.5, kind: 'customer', text: '退款大概多久到账？' },
        {
          at: 2.8,
          kind: 'note',
          text: '已电话回复：审批通过后 5 个工作日内原路退回。',
        },
        {
          at: 3,
          kind: 'note',
          text: '客户随后表示新同事下个月入职，培训名额继续保留，撤回退款申请。',
        },
        {
          at: 4,
          kind: 'customer',
          text: '就按刚才说的，名额留给新同事，退款先不办了。',
        },
        {
          at: 5,
          kind: 'note',
          text: '已电话回复：好的，退款申请已撤回，培训名额保留到年底。',
        },
        { at: 6, kind: 'complete' },
      ],
    },
    {
      key: 'qrPrint',
      company: 'haichuan',
      contact: 'xielei',
      title: '发货单打印模板里的二维码打出来扫不了',
      description:
        '我们用模板打印发货单，二维码是订单号。打出来的二维码很小，扫码枪和手机都扫不出来。',
      priority: 'normal',
      source: 'portal',
      tags: ['plugin'],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 700,
      steps: [
        { at: 1, kind: 'assign', to: 'agentB' },
        {
          at: 2,
          kind: 'reply',
          text: '谢主管您好，麻烦把模板文件和一张打印出来的照片发给我们。',
        },
        { at: 3, kind: 'customer', text: '已发到您的邮箱。' },
        {
          at: 4,
          kind: 'reply',
          text: '模板里二维码的尺寸设得太小，热敏打印机分辨率不够。把二维码放大到 3 厘米以上再打印就可以扫了。',
        },
        { at: 5, kind: 'customer', text: '放大以后能扫了，谢谢。' },
        { at: 5.5, kind: 'complete' },
      ],
    },
    // huaxin: overdue by days on the 24×7 service. Its latest reply keeps it near the top of a list.
    {
      key: 'dataMigration',
      company: 'huaxin',
      contact: 'caizhiqiang',
      title:
        '从 NocoBase 2 迁到 3 的历史工单数据导入卡在 60%，旧系统下个月就要下线',
      description:
        '3 上的工单系统已经建好，历史数据的导入任务提交后前两天进度正常，之后就一直停着，日志里也没有报错。我们已经通知各部门旧系统的下线时间，不能再往后拖。',
      priority: 'normal',
      source: 'discord',
      group: 'huaxinDiscord',
      tags: ['deploy'],
      owner: null,
      createdBy: 'agentA',
      createdHoursAgo: 120,
      steps: [
        { at: 0.5, by: 'supervisor', kind: 'assign', to: 'admin' },
        {
          at: 1,
          kind: 'reply',
          text: '蔡经理您好，已收到，我们先看一下导入任务卡在哪一步。',
        },
        {
          at: 2,
          kind: 'customer',
          text: '好的。旧系统下个月下线，这个月必须迁完。',
        },
        {
          at: 3,
          kind: 'reply',
          chat: 'inChannel',
          text: '明白。目前卡在附件导入，附件量比预估大很多，我们在调整分批策略。',
        },
        {
          at: 30,
          kind: 'note',
          text: '分批策略调整后速度还是不够，需要客户再加一台导入用的机器。',
        },
        { at: 30.1, kind: 'participants', add: ['supervisor'] },
        {
          at: 70,
          kind: 'customer',
          from: 'fangjunjie',
          // The import job's log, stopped at 60%, and the attachments it has not reached.
          attachments: [
            {
              kind: 'text',
              name: 'import-job-log.txt',
              mimeType: 'text/plain',
              text: '09:02:13 INFO  import started: tickets=48210, attachments=126540\n18:40:55 INFO  tickets imported: 48210/48210\n02:17:08 INFO  attachments imported: 75924/126540 (60%)\n02:17:08 INFO  batch 761 queued\n',
            },
            {
              kind: 'text',
              name: 'pending-attachments.csv',
              mimeType: 'text/csv',
              text: 'ticket,attachment,sizeMB,status\nHX-2019-00412,contract-scan.pdf,48.2,pending\nHX-2019-00413,site-survey.zip,212.6,pending\nHX-2020-01187,acceptance-report.pdf,36.9,pending\nHX-2021-02254,network-diagram.vsdx,18.4,pending\n',
            },
          ],
          text: '进度还是 60%，能给个明确的完成时间吗？',
        },
        {
          at: 71,
          kind: 'reply',
          text: '抱歉让您久等。新机器到位后预计两天迁完，我们明天给您确切时间。',
        },
        {
          at: 118,
          kind: 'customer',
          text: '已经超过约定时间了，今天能有结果吗？',
        },
        {
          at: 119.5,
          kind: 'reply',
          chat: 'failed',
          text: '抱歉，机器今天才到位，已经开始导入，今晚把进度发给您。',
        },
      ],
    },
    // On the 24×7 service with nobody on it: its first response is overdue.
    {
      key: 'nightChangeFailed',
      company: 'huaxin',
      contact: 'caizhiqiang',
      title:
        '昨晚变更窗口升级 Core 之后，工单接口一直返回 502，运维值班在等回复',
      description:
        '今早上班发现计费系统调用工单接口全部 502。昨晚把 Studio 里合并的 Core 升级构建成新镜像换上了，我们这边没有改别的配置。',
      priority: 'high',
      source: 'api',
      apiClient: 'huaxinItsm',
      externalId: 'INC-20418',
      tags: ['deploy', 'outage'],
      owner: null,
      createdBy: 'agentA',
      createdHoursAgo: 3,
      steps: [
        {
          at: 1,
          kind: 'customer',
          text: '运维值班问有没有人在看？现在工单都同步不过去。',
        },
        {
          at: 1.5,
          kind: 'note',
          text: '暂时还没有分配负责人，已在群里找熟悉这个客户部署的同事。',
        },
        { at: 1.6, kind: 'participants', add: ['supervisor'] },
        { at: 2.2, kind: 'customer', text: '已经影响到早班了，请尽快回复。' },
        {
          at: 2.6,
          kind: 'note',
          text: '初步怀疑新镜像没有正常启动（迁移报错时健康检查过不了），或者新部署的端口映射和反向代理的上游对不上。',
        },
      ],
    },
    {
      key: 'v2License',
      company: 'huaxin',
      contact: 'caizhiqiang',
      title:
        '我们是 NocoBase 2 企业版用户，升级期还没过，能直接用 NocoBase 3 吗',
      description:
        '今年想把工单系统迁到 NocoBase 3。我们的 2.x 企业版升级与技术支持还有半年，想确认要不要重新购买。',
      priority: 'normal',
      source: 'portal',
      tags: ['license'],
      owner: null,
      createdBy: 'agentA',
      createdHoursAgo: 330,
      steps: [
        { at: 1, kind: 'assign', to: 'agentA' },
        {
          at: 2,
          kind: 'reply',
          text: '蔡经理您好，NocoBase 2 专业版或企业版在升级有效期内，可以直接使用 NocoBase 3，不用重新购买；2.x 和 3.x 会长期并行维护，具体以官网说明为准。',
        },
        { at: 3, kind: 'customer', text: '那 3 的环境里商业功能要怎么开通？' },
        {
          at: 4,
          kind: 'reply',
          text: '在 3 里使用商业插件和 Studio 需要 NocoBase Pro token，核对升级期后已为您开通，获取方式已发到您的邮箱。',
        },
        { at: 6, kind: 'customer', text: '测试环境已经装好商业插件了，谢谢。' },
        { at: 6.5, kind: 'complete' },
      ],
    },
    {
      key: 'scheduleTimezone',
      company: 'huaxin',
      contact: 'caizhiqiang',
      title: '定时任务的触发时间比设置的晚了 8 个小时',
      description:
        '我们设置了每天 8 点生成前一天的工单日报，结果每天下午 4 点才生成。',
      priority: 'normal',
      source: 'api',
      apiClient: 'huaxinItsm',
      externalId: 'INC-19873',
      tags: ['workflow'],
      owner: null,
      createdBy: 'agentA',
      createdHoursAgo: 640,
      steps: [
        { at: 1, kind: 'assign', to: 'agentA' },
        {
          at: 2,
          kind: 'reply',
          text: '蔡经理您好，请问这个定时任务的计划里有没有写时区？',
        },
        { at: 3, kind: 'customer', text: '没有专门设置过。' },
        {
          at: 4,
          kind: 'reply',
          text: '计划没写时区时按 UTC 执行，比北京时间晚 8 小时，改服务器时区不起作用。请让开发者在计划里写上时区 Asia/Shanghai，部署后就对了。',
        },
        { at: 20, kind: 'customer', text: '今天 8 点准时生成了。' },
        { at: 20.5, kind: 'complete' },
      ],
    },
    {
      key: 'migrationPlan',
      company: 'huaxin',
      contact: 'caizhiqiang',
      title: '计划把工单系统从 NocoBase 2 迁到 3，想了解迁移方案',
      description:
        '旧系统里有五年的工单和附件，想先了解迁移要分几步、需要停机多久。',
      priority: 'low',
      source: 'api',
      apiClient: 'huaxinItsm',
      externalId: 'INC-19102',
      tags: ['deploy'],
      owner: null,
      createdBy: 'agentA',
      createdHoursAgo: 1000,
      steps: [
        { at: 1, kind: 'assign', to: 'agentA' },
        {
          at: 2,
          kind: 'reply',
          text: '蔡经理您好，2 和 3 的结构不同，不能直接升级：要先在 3 上重新开发工单系统，再导入业务数据和附件。建议先在测试环境演练导入，附件可以在切换前后分批导入。',
        },
        { at: 4, kind: 'customer', text: '切换当天要停机多久？' },
        {
          at: 5,
          kind: 'reply',
          text: '取决于最后一批增量数据的量，一般安排在夜间变更窗口，几个小时内完成。',
        },
        { at: 7, kind: 'customer', text: '明白了，我们按这个排期。' },
        { at: 7.5, kind: 'complete' },
      ],
    },
    // One fault from three customers in their own words, since the same Core release. lvyuan's is linked to the R&D
    // task; grouping can propose linking the other two.
    {
      key: 'scheduleTwiceJinhe',
      company: 'jinhe',
      contact: 'pengshuhua',
      title: '每天早上 9 点的逾期提醒邮件，这两天每个客户都收到了两封',
      description:
        '我们用定时任务每天 9 点给逾期客户发提醒邮件。前天升级到最新的 Core 之后，每个客户都收到两封一模一样的邮件，有客户来问是不是重复催款了。',
      // As the customer submitted it, normal and untagged: its triage (`triages` below) sets the priority and tags.
      priority: 'normal',
      source: 'portal',
      tags: [],
      owner: null,
      createdBy: 'supervisor',
      createdHoursAgo: 56,
      steps: [
        { at: 0.5, kind: 'assign', to: 'supervisor' },
        {
          at: 1,
          kind: 'reply',
          text: '彭主管您好，已收到，请把这个定时任务最近两天的触发记录截图发给我们。',
        },
        {
          at: 2,
          kind: 'customer',
          text: '截图已发。触发记录里每天 9 点都有两条，时间只差几毫秒。',
        },
        {
          at: 3,
          kind: 'note',
          text: '同一个定时触发在同一时刻生成了两条执行。客户是单实例部署，不是多实例重复调度。',
        },
        {
          at: 5,
          kind: 'reply',
          text: '初步判断和这次升级有关，研发在确认。修好之前，可以让开发者在发送前先检查：同一计划时间已经发过的就跳过，做法已发到您的邮箱。',
        },
        {
          at: 30,
          kind: 'customer',
          text: '今天又发了两遍，我们财务已经开始质疑系统了，什么时候能彻底修好？',
        },
      ],
      // What a real run of the shipped triage skill found on this ticket when it came in (deepseek-flash,
      // 2026-11-26, skill v6), set on it by the agent itself.
      triages: [
        {
          at: 0.005,
          priority: 'high',
          tags: ['workflow', 'deploy'],
          reason:
            '客户称“前天升级到最新的 Core 之后，每个客户都收到两封一模一样的邮件”，定时提醒任务在升级后重复发送，影响所有逾期客户且暂无绕行办法，故定为高。',
          model: 'deepseek/deepseek-flash',
          skillVersion: 'v6',
        },
      ],
      // What a real run of the shipped investigation skill wrote on this ticket (deepseek-flash, 2026-11-26, skill
      // v24), placed right after its triage, before any colleague answered. The run was made once the story stood
      // whole, so it also found the two tickets of other companies reporting the same problem and the task that
      // follows it; those came in after this one, so the lines naming them are left out, and the same-problem look
      // counts none. What it found in the runbook, on GitHub and in the code stands as the run wrote it.
      investigation: {
        at: 0.006,
        avoid: [
          '不要向客户承诺具体的修复时间或补丁发布日期。',
          '不要把重复发信归因于客户的定时任务配置有误。',
          '不要把内部研发任务编号或事故手册内容直接发给客户。',
        ],
        note: [
          '### 结论与状态',
          '客户需要停掉升级后重复发送的逾期提醒邮件，并知道修复进展。这是事故手册已收录的定时任务重复触发问题 “事故手册：Core 升级后定时任务重复触发”。',
          '',
          '### 已做',
          '客户还没有尝试任何处理。团队这边也还没有动作，尚未回复客户。',
          '',
          '### 相关信息',
          '- “事故手册：Core 升级后定时任务重复触发” 内部事故手册，覆盖本问题的现象判断、临时办法和对外口径。',
          '- [nocobase/nocobase#6155 Duplicate Execution of Workflow Task Nodes Under High Load](https://github.com/nocobase/nocobase/issues/6155) 已关闭，讲的是 v1 版本高负载下工作流任务节点重复执行，属另一个大版本；GitHub 侧读取的是默认分支，客户未提供版本。',
          '- **代码推断**：计划未指定时跟随 `jobs.default` 执行后端，cron 未给时区时按 UTC 计算 [config/scheduler.ts](https://github.com/nocobase/nocobase/blob/c12d9908658dc3c855e4c9b3f35ab6c24340e961/packages/templates/app-template-default/server/config/scheduler.ts)、[schedule/types.ts](https://github.com/nocobase/nocobase/blob/c12d9908658dc3c855e4c9b3f35ab6c24340e961/packages/libs/jobs/src/schedule/types.ts)、[config/scheduler.ts](https://github.com/nocobase/nocobase/blob/c12d9908658dc3c855e4c9b3f35ab6c24340e961/packages/templates/app-template-examples/server/config/scheduler.ts)，需按客户实际部署核对执行后端与实例情况。',
          '',
          '### 建议下一步',
          '1. 按事故手册先核实：请客户提供任务管理页的触发记录截图，确认是单实例部署、升级后才出现。',
          '2. 按手册给客户临时办法：让开发者在任务执行时先检查，同一计划时间已处理过的跳过；同时协助清理重复数据、说明重复邮件的原因。',
          '3. 按手册对外口径回复进展，补丁发布后通知客户升级并确认不再重复。',
        ].join('\n'),
        sources: [
          { source: 'ticket', status: 'checked' },
          { source: 'companyTickets', status: 'checked' },
          { source: 'sameProblem', status: 'checked', count: 0 },
          { source: 'knowledge', status: 'checked', count: 5 },
          { source: 'tasks', status: 'skipped', reason: 'noLinkedTask' },
          {
            source: 'externalIssues',
            status: 'skipped',
            reason: 'noLinkedTask',
          },
          { source: 'githubIssues', status: 'checked', count: 6 },
          { source: 'codeAndReleases', status: 'checked', count: 8 },
        ],
        model: 'deepseek/deepseek-flash',
        skillVersion: 'v24',
      },
    },
    // A question the knowledge base cannot answer.
    {
      key: 'kingdeeErp',
      company: 'jinhe',
      contact: 'pengshuhua',
      title:
        '想把租赁合同和金蝶云星空打通，审批通过后自动生成应收单，有现成方案吗',
      description:
        '我们的合同审批在 NocoBase 里，财务用的是金蝶云星空。现在合同审批通过后，财务要在金蝶里再手工录一遍应收单。',
      priority: 'normal',
      source: 'portal',
      tags: ['datasource'],
      owner: null,
      createdBy: 'supervisor',
      createdHoursAgo: 10,
      steps: [
        {
          at: 0.5,
          kind: 'customer',
          text: '金蝶用的是公有云版本，财务那边已经开通了开放平台。',
        },
        {
          at: 2,
          kind: 'customer',
          text: '有没有现成的插件或者连接器？需要我们在金蝶那边准备什么接口权限？',
        },
        {
          at: 3,
          kind: 'customer',
          text: '下个月起所有合同都要走这个流程，麻烦尽快告诉我们能不能做。',
        },
      ],
    },
    {
      key: 'contractUnique',
      company: 'jinhe',
      contact: 'pengshuhua',
      title: '合同编号字段想加唯一校验，避免重复录入',
      description:
        '前几天两个同事录了同一个合同编号，审批也都通过了，内审要求合同编号不能重复。',
      priority: 'low',
      source: 'portal',
      tags: ['modeling'],
      owner: null,
      createdBy: 'supervisor',
      createdHoursAgo: 450,
      steps: [
        { at: 1, kind: 'assign', to: 'supervisor' },
        {
          at: 3,
          kind: 'reply',
          text: '彭主管您好，可以在字段设置里把合同编号设为唯一。设置前要先处理掉已经重复的记录，否则保存不了。',
        },
        { at: 4, kind: 'customer', text: '重复的有两条，删掉一条就行吗？' },
        {
          at: 5,
          kind: 'reply',
          text: '是的，先确认保留哪一条，另一条删除或改号后再设置唯一。',
        },
        { at: 6, kind: 'customer', text: '设置好了，再录重复编号会提示了。' },
        { at: 6.5, kind: 'complete' },
      ],
    },
    {
      key: 'scheduleTwiceLvyuan',
      company: 'lvyuan',
      contact: 'cuiguoliang',
      title: '巡检工单每天生成了两份，现场工程师不知道该填哪一份',
      description:
        '定时任务每天 6 点按巡检计划生成当天的巡检工单。这两天每个电站都多出一份一模一样的工单，工程师两份都填了，统计也翻了一倍。',
      priority: 'high',
      source: 'portal',
      tags: ['workflow'],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 40,
      steps: [
        { at: 0.3, kind: 'assign', to: 'agentB' },
        {
          at: 0.6,
          kind: 'reply',
          text: '崔总您好，已收到，正在查这个定时任务的触发记录。',
        },
        {
          at: 1,
          kind: 'customer',
          text: '今天已经多出 120 多张工单了。最近的变更只有前天升级了 Core。',
        },
        {
          at: 2,
          kind: 'note',
          text: '定时触发在同一时刻执行了两次，已建任务请研发排查定时触发的调度。',
        },
        {
          at: 3,
          kind: 'reply',
          text: '我们确认是定时任务重复执行导致的，研发正在处理。多出来的工单可以按“创建时间 + 电站”筛选后批量删除，筛选条件已发给您。',
        },
        {
          at: 20,
          kind: 'customer',
          text: '已经清理掉了。修好之前每天都要这样清理吗？',
        },
        {
          at: 21,
          kind: 'reply',
          text: '修好之前，可以让开发者在生成前先检查：当天这个电站已有巡检工单就跳过，这样就不会再多出来。',
        },
      ],
    },
    // A discount only an approval grants, waiting.
    {
      key: 'enterpriseDiscount',
      company: 'lvyuan',
      contact: 'cuiguoliang',
      title: '下个月升级企业版，两家子公司也各部署一套，报价能不能打个折',
      description:
        '我们准备从专业版升级到企业版，同时给两家子公司各部署一套。三套一起采购，想看看价格上有没有空间。',
      priority: 'normal',
      source: 'portal',
      tags: ['license'],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 12,
      steps: [
        { at: 1, kind: 'assign', to: 'agentB' },
        {
          at: 2,
          kind: 'reply',
          text: '崔总您好，企业版按需报价。按授权协议，把你们开发的应用连同商业插件部署给两家子公司使用，不需要另买授权；报价单按一套企业版加两家子公司的部署服务出，今天发到您的邮箱。',
        },
        {
          at: 3,
          kind: 'note',
          text: '报价单已按一套企业版加两套部署服务发出。客户下个月从专业版升级，两家子公司各部署一套。',
        },
        {
          at: 5,
          kind: 'customer',
          text: '报价收到了。企业版和两家子公司的部署服务一起买，我们也是老客户了，能不能按八五折？',
        },
      ],
    },
    {
      key: 'dingtalkNotice',
      company: 'lvyuan',
      contact: 'cuiguoliang',
      title: '报修工单的钉钉通知发不出去',
      description:
        '报修提交后要发到工程师钉钉群，通知日志里钉钉渠道一直发送失败，群里收不到消息。',
      priority: 'normal',
      source: 'portal',
      tags: ['workflow'],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 280,
      steps: [
        { at: 1, kind: 'assign', to: 'agentB' },
        {
          at: 2,
          kind: 'reply',
          text: '崔总您好，请把通知日志里这条消息的报错发给我们。',
        },
        {
          at: 3,
          kind: 'customer',
          text: '报错说 Webhook 地址不是钉钉官方地址。',
        },
        {
          at: 4,
          kind: 'reply',
          text: '渠道里填的是你们内网代理转发的地址。钉钉渠道只接受钉钉官方的 HTTPS Webhook，也不跟随重定向，请改回钉钉机器人原始的 Webhook 地址。',
        },
        {
          at: 20,
          kind: 'customer',
          text: '改回原始地址以后，工程师群里能收到了。',
        },
        { at: 20.5, kind: 'complete' },
      ],
    },
    {
      key: 'stationScope',
      company: 'lvyuan',
      contact: 'cuiguoliang',
      title: '现场工程师只应该看到自己负责的电站，现在能看到全部',
      description:
        '工程师打开电站列表能看到全省 300 多个电站，总部希望每个人只看自己负责的那几个。',
      priority: 'normal',
      source: 'portal',
      tags: ['permission'],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 450,
      steps: [
        { at: 1, kind: 'assign', to: 'agentB' },
        {
          at: 2,
          kind: 'reply',
          text: '崔总您好，可以让 Agent 定义一个“我负责的电站”数据范围，在「角色与权限」里给“现场工程师”查看电站的操作选上它。',
        },
        { at: 3, kind: 'customer', text: '巡检工单和报修单也要一样吗？' },
        {
          at: 4,
          kind: 'reply',
          text: '是的，这两张表的操作要分别选范围。可以让 Agent 按“所属电站的负责人是当前用户”再定义一个范围，能看到电站不代表能看到它的工单。',
        },
        { at: 6, kind: 'customer', text: '都配好了，工程师现在只看到自己的。' },
        { at: 6.5, kind: 'complete' },
      ],
    },
    // zhongjian: two timers on the 24×7 service, at risk and overdue.
    {
      key: 'siteAttendance',
      company: 'zhongjian',
      contact: 'songjianhua',
      title: '长沙二号项目部昨天的考勤记录没有从外部数据源同步过来',
      description:
        '考勤机的数据写在一个 SQL Server 里，我们接成了外部数据源，再用定时任务同步到项目协同里。二号项目部有一部分人昨天的记录是空的。',
      priority: 'normal',
      source: 'feishu',
      group: 'zhongjianSupport',
      tags: ['datasource', 'workflow'],
      owner: null,
      createdBy: 'agentA',
      createdHoursAgo: 8,
      steps: [
        { at: 0.25, kind: 'assign', to: 'agentA' },
        { at: 0.5, kind: 'customer', text: '今天要核算工时，麻烦尽快。' },
        {
          at: 1,
          kind: 'reply',
          chat: 'inChannel',
          text: '宋主任您好，我们在排查考勤同步的工作流，麻烦提供一下缺失的人员名单。',
        },
        {
          at: 2,
          kind: 'customer',
          from: 'dumeiling',
          text: '我是行政这边管考勤的，只有二号项目部缺，其他项目部没问题。',
        },
        {
          at: 2.5,
          kind: 'reply',
          chat: 'failed',
          text: '明白，二号项目部昨天换过考勤机，我们重点查这块。',
        },
        {
          at: 4.5,
          kind: 'customer',
          text: '名单私信发给李工了，一共 12 个人，今天发工资前要补齐。',
        },
        {
          at: 6,
          kind: 'note',
          text: '新考勤机的设备编号没有登记在映射表里，流程里的条件把这些记录过滤掉了。',
        },
        {
          at: 7,
          kind: 'note',
          text: '已协助客户补登设备编号，准备重新执行昨天的同步。',
        },
      ],
    },
    {
      key: 'drawingUpload',
      company: 'zhongjian',
      contact: 'songjianhua',
      title: '超过 200 MB 的施工图纸上传到 90% 就报错，换网络也一样',
      description:
        '这批施工图单个文件都比较大，已经试过公司网络和手机热点，也换了两台电脑，都是传到快结束时失败。',
      priority: 'normal',
      source: 'feishu',
      group: 'zhongjianSupport',
      tags: ['performance'],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 7,
      steps: [
        { at: 0.1, kind: 'assign', to: 'agentB' },
        {
          at: 0.2,
          kind: 'customer',
          text: '文件都是 CAD 导出的 PDF，小于 200 MB 的没有问题。',
        },
        {
          at: 0.5,
          kind: 'reply',
          text: '您好，已收到，请问是所有项目都这样，还是只有某一个项目？',
        },
        {
          at: 1,
          kind: 'customer',
          text: '所有项目都一样，今天必须把图纸发给监理，能不能尽快看一下？',
        },
        {
          at: 2,
          kind: 'note',
          text: '内网的反向代理对上传请求有大小和超时限制，最后一段写入对象存储时超时。',
        },
        { at: 2.1, kind: 'participants', add: ['agentA'] },
        {
          at: 3.5,
          kind: 'customer',
          from: 'panzhiyong',
          text: '监理下午四点要图纸，有没有别的办法先传上去？',
        },
        {
          at: 4.5,
          kind: 'note',
          text: '可以先调大代理的上传大小和超时作为临时方案，需要客户运维今晚操作。',
        },
      ],
    },
    {
      key: 'damengMigration',
      company: 'zhongjian',
      contact: 'songjianhua',
      title: '集团要求国产化，想把主数据库从 PostgreSQL 换成达梦',
      description:
        '今年集团的信创检查要求核心系统用国产数据库。想确认达梦能不能用，迁移要怎么做。',
      priority: 'normal',
      source: 'feishu',
      group: 'zhongjianSupport',
      tags: ['deploy'],
      owner: null,
      createdBy: 'agentA',
      createdHoursAgo: 380,
      steps: [
        { at: 1, kind: 'assign', to: 'agentA' },
        {
          at: 2,
          kind: 'reply',
          text: '宋主任您好，达梦是专业版和企业版支持的信创数据库。建议先在测试环境用达梦新建应用，把数据迁过去验证，再安排生产切换。',
        },
        { at: 4, kind: 'customer', text: '自定义的 SQL 报表要改吗？' },
        {
          at: 5,
          kind: 'reply',
          text: '用到 PostgreSQL 专有语法的 SQL 需要改写，我们可以先帮您过一遍有哪些。',
        },
        { at: 30, kind: 'customer', text: '清单收到了，我们安排改写和演练。' },
        { at: 30.5, kind: 'complete' },
      ],
    },
    {
      key: 'offlineUpgrade',
      company: 'zhongjian',
      contact: 'songjianhua',
      title: '内网环境不能访问外网，升级时下载不了依赖和商业插件',
      description:
        '我们的生产环境在内网，在内网的构建机上按升级文档构建新镜像时，依赖和商业插件都下载不下来。',
      priority: 'high',
      source: 'feishu',
      group: 'zhongjianSupport',
      tags: ['deploy'],
      owner: null,
      createdBy: 'agentA',
      createdHoursAgo: 700,
      steps: [
        { at: 0.5, kind: 'assign', to: 'agentA' },
        {
          at: 1,
          kind: 'reply',
          text: '宋主任您好，企业版支持离线交付。可以在一台能联网的构建机上用升级后的源码构建镜像，商业插件用我们开通的私有仓库令牌安装；再用 docker save 导出镜像文件，拷入内网用 docker load 导入后升级。',
        },
        {
          at: 3,
          kind: 'customer',
          text: '收到了，导入以后要改哪些配置？',
        },
        {
          at: 4,
          kind: 'reply',
          text: '把 compose 文件里的镜像改成新标签，保留原来的 config.yml 和 storage 挂载即可；插件已经打进镜像，不用另外放。',
        },
        { at: 30, kind: 'customer', text: '升级完成了，谢谢。' },
        { at: 30.5, kind: 'complete' },
      ],
    },
    // A term signed but not begun: the ticket follows it, and the service row says it has not started. The customer
    // asks for on-site training beyond what was bought, which only an approval grants.
    {
      key: 'renheHandover',
      company: 'renhe',
      contact: 'xiaoyating',
      service: 'standard',
      title: '两周后服务才开始，想提前确认部署安排和需要准备的资料',
      description:
        '合同约定两周后开始服务，我们想趁现在把准备工作做好。服务器要准备什么配置？部署是远程做还是现场做？',
      priority: 'low',
      source: 'portal',
      tags: ['deploy'],
      owner: null,
      createdBy: 'agentA',
      createdHoursAgo: 20,
      steps: [
        { at: 1, kind: 'assign', to: 'agentB' },
        {
          at: 1.5,
          kind: 'reply',
          text: '肖经理您好，专业版包含一次部署服务，由我们远程完成。建议先确定服务器和数据库，资料清单稍后发您。',
        },
        {
          at: 5,
          kind: 'customer',
          text: '好的，服务器我们内部定一下，这两天告诉你们。',
        },
        {
          at: 6,
          kind: 'reply',
          text: '好的，资料清单已发到您邮箱，服务器准备好告诉我，我们按服务开始日期排期。',
        },
        {
          at: 8,
          kind: 'customer',
          text: '服务器定了。部署那天能不能再派工程师到青岛现场，给我们 20 位业务人员做两天培训？',
        },
      ],
    },
    // A how-to the help center answers, assigned, its last word the customer's.
    {
      key: 'fieldPermission',
      company: 'renhe',
      contact: 'xiaoyating',
      service: 'standard',
      title: '怎么设置字段级权限？想让前台看不到体检报告里的诊断结论',
      description:
        '我们在搭体检预约和报告管理。前台要能看到客户的预约和报告状态，但不能看到报告里的诊断结论和医生建议。',
      priority: 'normal',
      source: 'portal',
      tags: ['permission'],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 5,
      steps: [
        { at: 0.5, kind: 'assign', to: 'agentB' },
        {
          at: 1,
          kind: 'customer',
          text: '前台和医生用的是同一张“体检报告”数据表。',
        },
        {
          at: 2.5,
          kind: 'customer',
          text: '另外，前台导出数据的时候，这两个字段也不能导出。',
        },
        {
          at: 3,
          kind: 'customer',
          text: '配置好以后，要让前台重新登录才生效吗？',
        },
      ],
    },
    // On a service with no targets: its SLA is untracked.
    {
      key: 'roomSystemQuestion',
      company: 'yuelai',
      contact: 'weiqiming',
      title: '想了解能否把集团现有的会员卡系统接进来，没有时间要求',
      description:
        '集团今年想统一会员权益，前台办理入住时希望能直接查到会员卡信息。会员卡系统是第三方的，想先了解有没有做过类似的对接，需要我们提供什么资料。',
      priority: 'low',
      source: 'discord',
      group: 'yuelaiDiscord',
      tags: ['datasource'],
      owner: null,
      createdBy: 'agentA',
      createdHoursAgo: 6,
      steps: [
        { at: 0.5, kind: 'assign', to: 'agentA' },
        {
          at: 1,
          kind: 'reply',
          text: '魏总您好，可以对接。想确认一下，会员卡系统是提供接口，还是可以直接读它的数据库？',
        },
        { at: 2, kind: 'customer', text: '对方有接口文档，我发给您。' },
        {
          at: 3,
          kind: 'reply',
          text: '收到，我们看过文档后给您一个对接思路和大致工作量。',
        },
        {
          at: 4.5,
          kind: 'customer',
          text: '不着急，下季度做预算前有方案就可以。',
        },
        { at: 5, kind: 'reply', text: '好的，下周给您方案。' },
      ],
    },
    // The third customer with the same fault, who now asks for a person.
    {
      key: 'scheduleTwiceYuelai',
      company: 'yuelai',
      contact: 'weiqiming',
      title: '每天的营业日报邮件发了两封，店长们都在问是不是数据错了',
      description:
        '我们用社区版搭了营业日报，每天 23 点用定时任务汇总并发邮件。升级以后每家酒店的店长每天都收到两封日报，内容一模一样。',
      priority: 'high',
      source: 'portal',
      tags: ['workflow'],
      owner: null,
      createdBy: 'agentA',
      createdHoursAgo: 30,
      steps: [
        {
          at: 0.2,
          kind: 'customer',
          text: '是前天晚上升级以后开始的，之前一直正常。',
        },
        { at: 1, kind: 'assign', to: 'agentA' },
        {
          at: 1.5,
          kind: 'reply',
          text: '魏总您好，请问是所有酒店都收到两封，还是个别酒店？',
        },
        { at: 3, kind: 'customer', text: '40 家酒店都是两封，昨晚又是这样。' },
        {
          at: 20,
          kind: 'customer',
          text: '在线来回问了两天还是没解决，请安排人工技术支持直接联系我们的 IT。',
        },
      ],
    },
    {
      key: 'reportPrint',
      company: 'yuelai',
      contact: 'weiqiming',
      title: '营业日报导出 Excel 时，金额列都变成了文本',
      description:
        '财务拿到导出的日报要再求和，结果金额列全是文本，要一列列转成数字。',
      priority: 'low',
      source: 'discord',
      group: 'yuelaiDiscord',
      tags: ['modeling'],
      owner: null,
      createdBy: 'agentA',
      createdHoursAgo: 550,
      steps: [
        { at: 1, kind: 'assign', to: 'agentA' },
        {
          at: 3,
          kind: 'reply',
          text: '魏总您好，请问金额字段在数据表里是什么类型？',
        },
        { at: 4, kind: 'customer', text: '当时建成了单行文本。' },
        {
          at: 5,
          kind: 'reply',
          text: '文本字段导出就是文本。新建一个数字字段，把数据迁过去后替换掉原来的字段，导出就是数字了。',
        },
        { at: 30, kind: 'customer', text: '换成数字字段以后导出正常了。' },
        { at: 30.5, kind: 'complete' },
      ],
    },
    // A company with no service term at all: the ticket falls to the default service, with no mark.
    {
      key: 'mingshiTrial',
      company: 'mingshi',
      contact: 'sujiaxin',
      title: '社区版用户，创始人咨询素材库能否按项目分权限，并想试用商业插件',
      description:
        '苏总来电：团队二十来人，想按项目隔开素材的查看权限，也想试一下企业 SSO 和高级审批。还在比较方案，暂未购买服务。',
      priority: 'normal',
      source: 'manual',
      tags: ['permission'],
      owner: 'agentA',
      createdBy: 'agentA',
      createdHoursAgo: 9,
      steps: [
        {
          at: 0.5,
          kind: 'note',
          text: '已电话回复：社区版的角色和数据范围就能按项目隔离，发了权限配置的文档。苏总下周内部讨论后再联系。',
        },
        {
          at: 2,
          kind: 'note',
          text: '苏总想先试用商业插件，已转给销售，由销售沟通试用安排。',
        },
        {
          at: 6,
          kind: 'note',
          text: '销售已联系苏总，试用已安排好。这家还没有服务期，先走默认服务。',
        },
      ],
    },
    // A how-to the help center answers, unassigned.
    {
      key: 'externalMysql',
      company: 'mingshi',
      contact: 'lihaoyu',
      title: '社区版怎么接入我们已有的 MySQL 数据库，作为外部数据源？',
      description:
        '素材的元数据在一个现有的 MySQL 里，别的系统也在用，不想迁移，想直接在 NocoBase 里查看和编辑。',
      priority: 'normal',
      source: 'portal',
      tags: ['datasource'],
      owner: null,
      createdBy: 'agentB',
      createdHoursAgo: 7,
      steps: [
        {
          at: 0.5,
          kind: 'customer',
          text: 'MySQL 版本是 8.0，和 NocoBase 不在同一台服务器上。',
        },
        {
          at: 2,
          kind: 'customer',
          text: '接进来以后，原来的表结构会被改动吗？',
        },
        { at: 3, kind: 'customer', text: '需要给数据库账号开哪些权限？' },
      ],
    },
    // tongda: two timers on the 24×7 service, at risk and overdue; one reply promises what nobody can back.
    {
      key: 'dealerPortal',
      company: 'tongda',
      contact: 'zhangweidong',
      title: '两家下游经销商登录我们交付的门户后看不到授权列表，影响今天的报价',
      description:
        '经销商门户是我们用 NocoBase 交付的。两家经销商都能正常登录，昨天还能看到授权，今天列表是空的。他们要给终端客户报价，没有授权信息报不了。',
      priority: 'high',
      source: 'portal',
      tags: ['permission'],
      owner: null,
      createdBy: 'agentA',
      createdHoursAgo: 20.5,
      steps: [
        { at: 0.25, kind: 'assign', to: 'agentA' },
        {
          at: 0.5,
          kind: 'reply',
          text: '张经理您好，我们已定位到是经销商角色的数据范围配置问题，正在协助修复。',
        },
        {
          at: 2,
          kind: 'customer',
          text: '大概什么时候能修好？两家经销商都在催。',
        },
        {
          at: 3,
          kind: 'reply',
          text: '明天一定修好，您放心，保证不会再出问题。今天需要报价的话，可以先从后台把授权清单导出发给他们。',
        },
        { at: 4, kind: 'customer', text: '好的，先导出清单吧，谢谢。' },
        { at: 4.5, kind: 'reply', text: '导出的步骤已发到您的邮箱。' },
        {
          at: 10,
          kind: 'note',
          text: '数据范围里引用的“所属经销商”关系字段在升级后换了名字，已改好，等客户在测试环境验证。',
        },
        {
          at: 15,
          kind: 'customer',
          text: '今天早上还是看不到，修复上线了吗？',
        },
        {
          at: 15.5,
          kind: 'reply',
          text: '还在测试环境验证，今天中午前发布到生产，发布后马上通知您。',
        },
      ],
    },
    {
      key: 'orderApiDown',
      company: 'tongda',
      contact: 'zhangweidong',
      title: '交付给分销商的订单系统从今早开始接口全部超时，下游客户都下不了单',
      description:
        '这套订单系统是我们用企业版交付的，集群部署。现在所有下单调用都超时，也没有替代办法。我们这边近期没有发布过。',
      priority: 'urgent',
      source: 'manual',
      tags: ['performance', 'outage'],
      owner: 'supervisor',
      createdBy: 'supervisor',
      createdHoursAgo: 7,
      steps: [
        {
          at: 0.2,
          kind: 'note',
          text: '已电话回复：张经理您好，已升级处理，技术团队正在排查，有进展马上同步。',
        },
        { at: 0.25, kind: 'participants', add: ['agentA', 'agentB'] },
        {
          at: 1,
          kind: 'customer',
          text: '有初步原因了吗？下游已经在群里催了。',
        },
        {
          at: 1.2,
          kind: 'note',
          text: '已电话回复：初步看是数据库连接耗尽，正在协助扩容和限流。一小时内给您下一步进展。',
        },
        {
          at: 2,
          kind: 'note',
          text: '连接耗尽由一个没走索引的慢查询引发，已协助客户结束查询并加索引。',
        },
        {
          at: 3,
          kind: 'customer',
          text: '现在偶尔能下单了，但还是有一半超时。',
        },
        {
          at: 3.5,
          kind: 'note',
          text: '已电话回复：慢查询已处理，连接数在回落。请再观察半小时。',
        },
        { at: 6, kind: 'note', text: '超时率还有 15%，继续排查缓存命中率。' },
      ],
    },
    {
      key: 'resaleQuestion',
      company: 'tongda',
      contact: 'zhangweidong',
      title: '用专业版做的经销商门户，能不能卖给我们的多个下游客户',
      description:
        '我们想把这套门户做成标准方案，卖给更多分销商。想确认授权上是否允许，要不要每家另外买。',
      priority: 'normal',
      source: 'api',
      apiClient: 'tongdaPortal',
      externalId: 'PRT-3391',
      tags: ['license'],
      owner: null,
      createdBy: 'supervisor',
      createdHoursAgo: 300,
      steps: [
        { at: 1, kind: 'assign', to: 'agentA' },
        {
          at: 2,
          kind: 'reply',
          text: '张经理您好，用专业版或企业版构建的应用可以销售给任意数量的客户，不需要额外付费；但不能把专业版、企业版本身分发给未获授权的公司，Studio 也不能部署给客户使用。具体以授权协议为准。',
        },
        {
          at: 3,
          kind: 'customer',
          text: '那每家分销商都部署一套的话，需要他们自己买授权吗？',
        },
        {
          at: 4,
          kind: 'reply',
          text: '不需要。按授权协议，你们可以把门户连同其中用到的商业插件部署到每家分销商的服务器上，或托管后提供给他们使用，不用为每套部署另买授权；分销商只能在这套门户里使用这些商业插件。',
        },
        { at: 6, kind: 'customer', text: '明白了，我们先整理一下客户名单。' },
        { at: 6.5, kind: 'complete' },
      ],
    },
    {
      key: 'studioForClient',
      company: 'tongda',
      contact: 'zhangweidong',
      title: '能不能把 Studio 单独卖给我们的客户，让他们自己用 Agent 改系统',
      description:
        '有几家客户看了演示，想自己用 Studio 维护我们交付的系统。想了解 Studio 能不能单独购买。',
      priority: 'low',
      source: 'api',
      apiClient: 'tongdaPortal',
      externalId: 'PRT-2764',
      tags: ['license', 'studio'],
      owner: null,
      createdBy: 'supervisor',
      createdHoursAgo: 870,
      steps: [
        { at: 1, kind: 'assign', to: 'agentA' },
        {
          at: 2,
          kind: 'reply',
          text: '张经理您好，Studio 不单独销售，包含在专业版和企业版中，以官网为准。客户想自己用的话，需要他们自己购买专业版或企业版。',
        },
        { at: 3, kind: 'customer', text: '那我们可以帮客户采购吗？' },
        {
          at: 4,
          kind: 'reply',
          text: '客户需要自己取得商业许可，可以向 NocoBase 或代理商购买；你们可以协助客户联系采购，报价由我们的销售出具。',
        },
        { at: 6, kind: 'customer', text: '好的，我们和客户沟通一下。' },
        { at: 6.5, kind: 'complete' },
      ],
    },
    // More tickets that came by email, a week or two old, so this week's counts stay as the agents' story has them.
    {
      key: 'signaturePrint',
      company: 'kangrui',
      contact: 'sunli',
      title: '审批单打印预览里电子签名图片显示为空白',
      description:
        '审批流程走完后，打印预览里“审批人签名”一栏是空的。签名图片在附件字段里能正常打开，只是打印模板里不显示。',
      priority: 'normal',
      source: 'email',
      tags: ['workflow'],
      owner: 'agentB',
      createdBy: 'agentB',
      createdHoursAgo: 230,
      steps: [
        {
          at: 1.5,
          kind: 'reply',
          text: '孙工您好，已收到。请问打印模板里签名用的是图片类型还是附件字段的变量？方便的话请回复一下模板里签名那一格的设置。',
        },
        {
          at: 20,
          kind: 'customer',
          viaMail: true,
          text: '用的是附件字段的变量 {{signature}}，签名那一格设置的是“图片”类型，宽 120、高 40。',
        },
        {
          at: 23,
          kind: 'reply',
          text: '多谢。打印模板里的图片需要引用附件的地址 {{signature.url}}，而不是整个附件。改成这样再预览一次试试。',
        },
        {
          at: 26,
          kind: 'customer',
          viaMail: true,
          text: '改了以后签名能显示了，但有的签名是竖着写的，打印出来被压扁了。',
        },
        {
          at: 30,
          kind: 'reply',
          text: '竖版签名需要在图片设置里勾选“保持比例”，并把高度留空，模板会按宽度等比缩放。',
        },
        {
          at: 50,
          kind: 'customer',
          viaMail: true,
          text: '勾选保持比例后都正常了，谢谢！',
        },
        { at: 51, kind: 'complete' },
      ],
    },
    {
      key: 'ldapDepartment',
      company: 'huaxin',
      contact: 'dengyuting',
      title: 'LDAP 同步后部分用户的所属部门是空的',
      description:
        '我们用 LDAP 同步了 600 多个账号，其中大约 80 个人的所属部门是空的，其他信息都正常。这些人在 AD 里是有部门的。',
      priority: 'high',
      source: 'email',
      tags: ['auth'],
      owner: 'agentA',
      createdBy: 'agentA',
      createdHoursAgo: 300,
      // Her address was not on record yet: agentA matched it to her from pending mail.
      claimedBy: 'agentA',
      steps: [
        {
          at: 1,
          kind: 'reply',
          text: '邓工您好，已收到。请问部门为空的用户，在目录里是不是在多级 OU 下面？同步配置里“部门”映射的是哪个属性？',
        },
        {
          at: 6,
          kind: 'customer',
          viaMail: true,
          text: '是的，空的基本都在三级以下的 OU。部门映射的是 department 属性，有些人这个属性本身没填。',
        },
        {
          at: 8,
          kind: 'note',
          text: '已复现：department 为空时不会回退到 OU 路径。3.1.4 起同步设置里有“部门来源：OU 路径”。',
        },
        {
          at: 9,
          kind: 'reply',
          text: '原因找到了：这些用户的 department 属性为空，同步时没有回退到 OU。升级到 3.1.4 后，在同步设置里把“部门来源”改为“OU 路径”，再同步一次就会补上。',
        },
        {
          at: 70,
          kind: 'customer',
          viaMail: true,
          text: '升级后按 OU 路径同步，部门都带过来了，谢谢。',
        },
        { at: 71, kind: 'complete' },
      ],
    },
    {
      key: 'photoUpload',
      company: 'zhongjian',
      contact: 'yuanlijun',
      title: '移动端上传现场照片偶尔失败，提示“网络错误”',
      description:
        '工地的同事用手机上传巡检照片，十张里大概有一两张会失败，提示“网络错误”，重传有时能成功。电脑上传没有这个问题。',
      priority: 'high',
      source: 'email',
      tags: ['performance'],
      owner: 'agentB',
      createdBy: 'agentB',
      createdHoursAgo: 260,
      steps: [
        {
          at: 2,
          kind: 'reply',
          text: '袁工您好，已收到。请问失败时手机用的是 4G 还是工地的 Wi-Fi？单张照片大概多大？',
        },
        {
          at: 8,
          kind: 'customer',
          viaMail: true,
          text: '大多是在工地 Wi-Fi 下，照片 6 到 8MB，连拍几张一起传的时候最容易失败。',
        },
        {
          at: 10,
          kind: 'note',
          text: '网关上传超时是 30 秒，工地网络慢时多张大图并发上传会超时。需要客户运维调长超时；移动端自动压缩已作为需求提交产品评估。',
        },
        {
          at: 11,
          kind: 'reply',
          text: '初步判断是工地网络较慢时，多张大图同时上传超过了网关的超时时间。建议运维把上传超时调到 120 秒；移动端上传前自动压缩的需求我们也已提交给产品团队评估。',
        },
        { at: 30, kind: 'participants', add: ['supervisor'] },
        {
          at: 255,
          kind: 'customer',
          viaMail: true,
          text: '运维把超时调长后失败少了很多，但连拍 10 张以上还是会有一两张失败。还有什么能调的吗？',
        },
      ],
    },
    {
      key: 'pdfHeader',
      company: 'tongda',
      contact: 'wanghuilan',
      title: '导出的 PDF 报表页眉页脚和正文重叠',
      description:
        '从售后工单列表导出的 PDF 报表，页眉和页脚压在了正文上，前两行和最后两行看不清。',
      priority: 'normal',
      source: 'email',
      tags: ['plugin'],
      owner: 'agentA',
      createdBy: 'agentA',
      createdHoursAgo: 330,
      steps: [
        {
          at: 3,
          kind: 'reply',
          text: '汪主管您好，已收到。请问是所有报表都这样，还是只有横向的报表？',
        },
        {
          at: 5,
          kind: 'customer',
          viaMail: true,
          text: '只有横向的报表这样，纵向的正常。',
        },
        {
          at: 7,
          kind: 'reply',
          text: '横向报表的模板需要单独设置页边距：现在上下边距是 10mm，页眉页脚高 15mm，所以压到了正文。把上下边距改成 20mm 就好。',
        },
        {
          at: 30,
          kind: 'customer',
          viaMail: true,
          text: '改了边距后正常了，谢谢。',
        },
        { at: 31, kind: 'complete' },
      ],
    },
    {
      key: 'leaseReminder',
      company: 'jinhe',
      contact: 'jiangwenbo',
      title: '续租合同到期提醒没有按设定的提前 15 天发出',
      description:
        '合同到期提醒设置的是提前 15 天通知客户经理，但合同 JH-2026-0412 到期前一直没有收到提醒。',
      priority: 'normal',
      source: 'email',
      tags: ['workflow'],
      owner: null,
      createdBy: 'supervisor',
      createdHoursAgo: 200,
      steps: [
        { at: 4, by: 'supervisor', kind: 'assign', to: 'agentA' },
        {
          at: 5,
          kind: 'reply',
          text: '蒋工您好，已收到。请问提醒是用日期字段触发的吗？这份合同的到期日是什么时候录入的？',
        },
        {
          at: 22,
          kind: 'customer',
          viaMail: true,
          text: '是日期字段触发，提前 15 天。这份合同是年初录入的，提醒规则是上个月才建的。',
        },
        {
          at: 25,
          kind: 'note',
          text: '日期字段触发只为规则建立后新增或修改过的记录排期，之前录入的合同需要补排一次。',
        },
        {
          at: 26,
          kind: 'reply',
          text: '原因是这份合同在提醒规则建立前就录入了，日期字段触发只为之后新增或修改过的记录排期。在工作流里执行一次“为已有记录补排”，之前的合同就会按规则提醒。',
        },
        {
          at: 194,
          kind: 'customer',
          viaMail: true,
          text: '补排之后大部分合同正常了，但有 3 份合同的到期日是空的，这种会怎么处理？',
        },
        {
          at: 195,
          kind: 'reply',
          text: '到期日为空的合同不会排期提醒。请先把这 3 份合同的到期日补上，补好后会自动排期；补完回复我们一下，我们再帮您确认。',
        },
        { at: 195.2, kind: 'pause', substatus: 'waitingCustomer' },
      ],
    },
    // From the web form: answered by mail from the demo mailbox, as the form's tickets are.
    {
      key: 'formInvoiceExport',
      company: 'huaxin',
      contact: 'dengyuting',
      title: '计费对账表导出 PDF 时金额列被截断',
      description:
        '月底对账导出 PDF，金额超过百万的行最后两位显示不全，页面上看是完整的。用的是专业版，打印模板是我们自己做的。',
      priority: 'normal',
      source: 'form',
      form: { name: '邓婷', company: '华信通信' },
      tags: ['modeling'],
      owner: 'agentB',
      createdBy: 'agentB',
      createdHoursAgo: 260,
      steps: [
        {
          at: 2,
          kind: 'reply',
          text: '邓工您好，是打印模板里金额列的宽度固定了。把该列宽度改成“自适应”，或把字号调小一号即可，修改步骤附在下面。',
        },
        {
          at: 6,
          kind: 'customer',
          viaMail: true,
          text: '改成自适应以后可以了，但表头和下面的数字没对齐。',
        },
        {
          at: 7,
          kind: 'reply',
          text: '表头单元格也设成右对齐就能对齐，和数字列一致。',
        },
        {
          at: 20,
          kind: 'customer',
          viaMail: true,
          text: '对齐了，这个月的对账单已经导出发出去了，谢谢。',
        },
        { at: 20.5, kind: 'complete' },
      ],
    },
    {
      key: 'formUpgradeQuote',
      company: 'lvyuan',
      contact: 'tanxiaoyu',
      title: '咨询专业版升级到企业版的费用和需要多久',
      description:
        '我们准备在三个光伏电站推广，想了解从专业版升级到企业版的费用，升级要停机多久，数据会不会受影响。',
      priority: 'low',
      source: 'form',
      // Typed in a hurry: the company as the site calls itself.
      form: { name: '谭宇（现场）', company: '绿源光伏' },
      tags: ['license'],
      owner: 'supervisor',
      createdBy: 'supervisor',
      createdHoursAgo: 420,
      // Waited for a colleague, who made it a ticket by hand.
      claimedBy: 'supervisor',
      steps: [
        {
          at: 3,
          kind: 'reply',
          text: '谭工您好，升级只需更换授权并重启服务，十分钟左右，数据不受影响。费用和部署方式我们的同事今天会单独发报价给您。',
        },
        {
          at: 8,
          kind: 'customer',
          viaMail: true,
          text: '三个电站的数据在同一个数据库里，升级要每个电站分别做吗？',
        },
        {
          at: 9,
          kind: 'reply',
          text: '同一个部署只需升级一次，三个电站一起生效。',
        },
        {
          at: 24,
          kind: 'customer',
          viaMail: true,
          text: '报价收到了，我们内部走流程，下个月统一升级。',
        },
        { at: 25, kind: 'complete' },
      ],
    },
    {
      key: 'formLoginLocked',
      company: 'renhe',
      contact: 'chengkai',
      title: '管理员账号密码输错几次后被锁，怎么解锁',
      description:
        '同事帮忙登录时输错了几次密码，现在管理员账号提示已锁定，其他管理员也不在，能怎么处理？',
      priority: 'high',
      source: 'form',
      form: { name: '程凯', company: '仁和健康' },
      tags: ['auth'],
      owner: 'agentA',
      createdBy: 'agentA',
      createdHoursAgo: 600,
      steps: [
        {
          at: 0.5,
          kind: 'reply',
          text: '程工您好，锁定 30 分钟后会自动解除；着急的话可以在服务器上执行解锁命令，命令和说明附在下面。',
        },
        {
          at: 1,
          kind: 'customer',
          viaMail: true,
          text: '用命令解开了，已经登录进去。能不能别让一个账号被别人试密码锁住？',
        },
        {
          at: 1.5,
          kind: 'reply',
          text: '可以在安全设置里调高锁定前允许的错误次数，或给其他同事单独开管理员账号，避免共用。',
        },
        {
          at: 3,
          kind: 'customer',
          viaMail: true,
          text: '已经给同事单独开了账号，谢谢。',
        },
        { at: 3.5, kind: 'complete' },
      ],
    },
    // Still open, as the history's two email tickets are: one waiting on the team, one waiting for the customer.
    {
      key: 'formDeviceImport',
      company: 'kangrui',
      contact: 'sunli',
      title: '设备台账批量导入后，部分设备的使用科室是空的',
      description:
        '用 Excel 导入了 1200 多台设备，导入提示全部成功，但有 80 多台设备的“使用科室”是空的。Excel 里这些行的科室都填了，名称和系统里的科室一样。',
      priority: 'high',
      source: 'form',
      form: { name: '孙立伟', company: '康瑞医疗器械' },
      tags: ['datasource'],
      owner: 'agentA',
      createdBy: 'agentA',
      createdHoursAgo: 230,
      steps: [
        {
          at: 3,
          kind: 'reply',
          text: '孙工您好，已收到。请把导入用的 Excel 和几台科室为空的设备编号回复给我们，我们对一下科室名称的匹配。',
        },
        {
          at: 20,
          kind: 'customer',
          viaMail: true,
          text: 'Excel 已附上，科室为空的设备编号是 KR-EQ-0412、KR-EQ-0587、KR-EQ-0903，都在“检验科”下面。',
        },
        {
          at: 24,
          kind: 'note',
          text: '“检验科”在系统里有两条：一条已停用，一条在用。导入按名称匹配时取到了停用的那条，关联被过滤掉。需要确认导入的匹配规则能否只取在用的记录。',
        },
        {
          at: 26,
          kind: 'reply',
          text: '原因是系统里有两个“检验科”，其中一个已停用，导入按名称匹配到了停用的那个。我们在确认导入能否只匹配在用的科室，有结论后告诉您；这期间可以先把停用的那条改个名字再重新导入这 80 多行。',
        },
        { at: 30, kind: 'participants', add: ['supervisor'] },
        {
          at: 220,
          kind: 'customer',
          viaMail: true,
          text: '改名后重新导入，科室都有了。但其他几个基础表也有停用的重名记录，导入能不能直接只匹配在用的？我们下个月还要导两批。',
        },
      ],
    },
    {
      key: 'formShiftExport',
      company: 'xinghe',
      contact: 'yangfan',
      title: '门店排班表导出 Excel 后，日期列变成了一串数字',
      description:
        '排班表在页面上日期显示正常，导出 Excel 打开后日期列变成 46000 左右的数字。各门店店长都是用这份 Excel 发给店员的。',
      priority: 'normal',
      source: 'form',
      form: { name: '杨帆', company: '星禾' },
      tags: ['modeling'],
      owner: 'agentB',
      createdBy: 'agentB',
      createdHoursAgo: 180,
      steps: [
        {
          at: 2,
          kind: 'reply',
          text: '杨经理您好，这串数字是 Excel 的日期序号，说明导出的是日期值，只是单元格没有日期格式。请问排班日期在数据表里是“日期”字段还是文本字段？',
        },
        {
          at: 9,
          kind: 'customer',
          viaMail: true,
          text: '是日期字段。用 WPS 打开是正常的，用 Excel 打开才是数字。',
        },
        {
          at: 11,
          kind: 'note',
          text: '导出时日期列没有写单元格格式，WPS 会按值猜成日期，Excel 不会。导出设置里可以给字段指定格式。',
        },
        {
          at: 12,
          kind: 'reply',
          text: '在导出设置里给“排班日期”指定格式 yyyy-mm-dd 后再导出，用 Excel 打开就会显示成日期。您试一下，有问题回复这封邮件即可。',
        },
        { at: 12.2, kind: 'pause', substatus: 'waitingCustomer' },
      ],
    },
    ...multilingualTickets,
  ],
  tasks: [
    {
      key: 'replayMes',
      title: '重新执行 MES 同步工作流的失败记录',
      description:
        'ERP 网关恢复后，按时间顺序重新执行今天 9 点以后失败的“工单同步 ERP”执行，并核对 ERP 中的工单数量。',
      owner: 'agentA',
      createdBy: 'agentA',
      tickets: ['mesSync'],
      createdHoursAgo: 4,
      dueHours: 2,
      notes: [
        {
          at: 1,
          text: '已重新执行 31 条，剩余 12 条报主数据缺失，需要客户补物料编码。',
        },
        {
          at: 2,
          by: 'supervisor',
          text: '@{agentA} 缺物料编码的 12 条，先把清单发给客户的 MES 负责人，等他们补完再重跑。',
        },
        {
          at: 3,
          by: 'agentA',
          text: '清单已发，客户说今天下班前补齐。',
        },
      ],
    },
    {
      key: 'slowQuery',
      title: '排查调度看板慢查询',
      description:
        '分析早高峰的慢查询日志，给出索引和列表页默认排序的优化方案。',
      owner: 'agentA',
      createdBy: 'agentB',
      tickets: ['dispatchSlow'],
      createdHoursAgo: 24,
      dueHours: 24,
      notes: [
        {
          at: 2,
          text: '定位到按关联字段“车辆位置”排序时没有走索引，正在验证改为创建时间排序的效果。',
        },
        {
          at: 5,
          by: 'agentB',
          text: '@{agentA} 我在测试库上给“车辆位置”加了复合索引试了下，排序从 4.8 秒降到 0.3 秒，要不要直接建索引？',
        },
        {
          at: 8,
          by: 'agentA',
          text: '建索引更稳妥，客户的排序习惯不用改。迁移已写好，等今晚维护窗口执行。',
        },
      ],
    },
    {
      key: 'scaleOut',
      title: '选课系统扩容评估',
      description:
        '评估开学季的并发量，确定数据库只读副本和多实例部署的规格与费用。',
      owner: 'supervisor',
      createdBy: 'agentA',
      tickets: ['peakTimeout'],
      createdHoursAgo: 7,
      dueHours: 6,
      notes: [
        {
          at: 1,
          by: 'agentA',
          text: '客户给了去年选课高峰的数据：峰值并发约 3000，单台应用 CPU 打满。',
        },
        {
          at: 3,
          by: 'supervisor',
          text: '@{agentB} 帮忙查一下文档里多实例部署对会话和文件存储的要求，评估报告里要写清楚。',
        },
        {
          at: 5,
          by: 'agentB',
          text: '多实例需要共享的 Redis 和对象存储，文档链接已贴进评估报告。',
        },
      ],
    },
    {
      key: 'licenseOffer',
      title: '准备恒通三号基地独立部署的服务报价',
      description:
        '三号基地沿用现有企业版授权。按独立部署的方案准备离线交付和现场部署服务的报价，注明人天、付款方式和服务期限。',
      owner: 'supervisor',
      createdBy: 'agentA',
      tickets: ['licenseQuota'],
      createdHoursAgo: 28,
      dueHours: -4,
      notes: [
        {
          at: 2,
          by: 'agentA',
          text: '三号基地要求独立部署、只在内网运行，按企业版单独授权报价。',
        },
        {
          at: 20,
          by: 'supervisor',
          text: '价格以官网为准，我按官网企业版出初稿，@{agentA} 帮忙补上三号基地的用户数和上线时间。',
        },
      ],
    },
    {
      key: 'firmwareCall',
      title: '周六升级前电话确认',
      description: '升级前一天与孙工确认停产窗口、备份情况和回滚方案。',
      owner: 'agentA',
      createdBy: 'agentA',
      tickets: ['firmwareSchedule'],
      createdHoursAgo: 19,
      dueHours: 28,
      notes: [
        {
          at: 4,
          by: 'supervisor',
          text: '@{agentA} 电话里顺便确认一下他们升级前有没有做完整备份。',
        },
        {
          at: 6,
          by: 'agentA',
          text: '已约周五下午三点电话，备份会提醒。',
        },
      ],
    },
    {
      key: 'renewalPlan',
      title: '云帆续购与升级企业版方案沟通',
      description: '整理专业版与企业版的差异和续购方案，约陈总下周沟通。',
      owner: 'agentB',
      createdBy: 'supervisor',
      tickets: ['renewalQuote'],
      createdHoursAgo: 3,
      dueHours: 48,
      notes: [
        {
          at: 1,
          by: 'agentB',
          text: '云帆想先弄清企业版和专业版在多应用、审计日志上的差别，我整理一份对比给他们。',
        },
        {
          at: 2,
          by: 'supervisor',
          text: '对比以官网的版本说明为准，别自己承诺功能。',
        },
      ],
    },
    {
      key: 'fixEncoding',
      title: '给恒通写导出 Excel 编码的修改说明',
      description:
        '恒通应用里的导出生成文件时统一使用 UTF-8 编码，写成修改说明交给客户的 Agent。',
      owner: 'agentA',
      createdBy: 'agentA',
      tickets: ['excelEncoding'],
      createdHoursAgo: 197,
      dueHours: null,
      notes: [
        {
          at: 3,
          by: 'agentB',
          text: '@{agentA} 之前青石也遇到过同样的乱码，是导出没带 BOM，可以参考那次的说明。',
        },
        {
          at: 10,
          text: '修改说明已在测试应用里验证，发给客户。',
        },
      ],
      doneAt: 40,
    },
    {
      key: 'promoLogs',
      title: '整理大促期间工作流执行记录',
      description: '汇总延迟时段的订单号和首次响应时间，作为补偿依据。',
      owner: 'agentB',
      createdBy: 'agentB',
      tickets: ['promoSync'],
      createdHoursAgo: 259,
      dueHours: null,
      notes: [
        {
          at: 2,
          by: 'supervisor',
          text: '@{agentB} 统计时把重复触发和真正失败的分开列，罗总要看的是真正失败的那些。',
        },
        {
          at: 6,
          text: '共 214 单受影响，明细已发给罗总。',
        },
      ],
      doneAt: 15,
    },
    {
      key: 'certRenewal',
      title: '配置合作伙伴演示环境证书自动续期',
      description: '为合作伙伴演示环境配置证书自动续期和到期提醒。',
      owner: 'agentB',
      createdBy: 'agentB',
      tickets: ['sandboxCert'],
      createdHoursAgo: 189,
      dueHours: null,
      notes: [
        {
          at: 4,
          by: 'agentB',
          text: '演示环境的证书 90 天到期，续期脚本之前没放进定时任务。',
        },
        {
          at: 25,
          by: 'agentB',
          text: '已加进定时任务，每天检查一次，手动跑过一遍，续期成功。',
        },
      ],
      doneAt: 30,
    },
    // The R&D task the three customers' fault waits on, linked to one of them.
    {
      key: 'scheduleFix',
      title: '排查 Core 升级后定时任务重复触发',
      description:
        '多家客户升级到最新的 Core 后，定时任务在同一计划时间触发两次。排查定时任务的调度，修复后发布补丁。',
      owner: 'agentA',
      createdBy: 'agentB',
      tickets: ['scheduleTwiceLvyuan'],
      createdHoursAgo: 38,
      dueHours: 10,
      // Filed for R&D on GitHub, so the task closes with the issue.
      github: { number: 4821, assignee: 'zhou-yan' },
      notes: [
        {
          at: 4,
          text: '复现了：应用启动时定时触发被注册了两次，单实例部署也会出现。',
        },
        { at: 20, text: '修复已提交，补丁版本在测试，计划今晚发布。' },
      ],
    },
    // Ready to be completed: its notes say what was fixed and in which version.
    {
      key: 'pagingFix',
      title: '修复列表接口分页时返回重复记录',
      description:
        '列表接口按非唯一字段排序时，同一时刻写入的记录在相邻两页重复出现。排序时补上主键，修复后随补丁发布。',
      owner: 'agentB',
      createdBy: 'agentB',
      tickets: ['batchQueryDuplicates'],
      createdHoursAgo: 234,
      dueHours: 24,
      notes: [
        {
          at: 6,
          text: '已提给研发：排序字段值相同时再按主键排序。',
        },
        {
          at: 30,
          by: 'supervisor',
          text: '@{agentB} 研发那边有排期了吗？客户在问。',
        },
        {
          at: 48,
          by: 'agentB',
          text: '研发排进了 3.2.4，预计下周发布，已经回复客户。',
        },
        {
          at: 220,
          text: '研发已在 Core 3.2.4 中修复：列表接口在排序字段相同时会再按主键排序，相邻两页不再出现重复记录。补丁已发布，客户升级到 3.2.4 或更高版本即可，调用方式不用改。之前拉取的数据建议按 ID 去重后复核一次。',
        },
      ],
    },
    // Tasks on GitHub: an issue followed, a pull request merged, an issue closed, and one whose issue went out of reach;
    // the administrator has three of them, so My tasks shows each state.
    {
      key: 'gpsDriftIssue',
      title: '部分安卓机型上获取定位偏差过大',
      description:
        '司机移动端在部分安卓机型上取到的是基站定位，偏差可达数百米，导致签到失败。改为优先使用 GPS 定位，并在精度不足时提示用户重试。',
      owner: 'admin',
      createdBy: 'agentA',
      tickets: ['gpsDrift'],
      createdHoursAgo: 190,
      dueHours: null,
      notes: [],
      github: { number: 4808, assignee: 'lin-hao' },
    },
    {
      key: 'exportBomPr',
      title: '导出 Excel 时默认写入 UTF-8 BOM，避免中文列名乱码',
      description:
        '导出的 CSV 与 Excel 文件没有 BOM，旧版本 Excel 按系统编码打开，中文列名显示为乱码。导出时默认写入 UTF-8 BOM，并补充对应的测试。',
      owner: 'admin',
      createdBy: 'agentA',
      tickets: ['excelEncoding'],
      createdHoursAgo: 190,
      dueHours: null,
      notes: [],
      github: { number: 4790, pull: true, assignee: 'lin-hao' },
      doneAt: 70,
    },
    {
      key: 'cronTimezoneIssue',
      title: '定时计划未设置时区时按 UTC 执行，文档没有说明',
      description:
        '定时计划不写时区时按 UTC 计算触发时间，东八区的用户会晚 8 小时。文档中补充时区的写法，并在计划示例里写明 Asia/Shanghai。',
      owner: 'agentB',
      createdBy: 'agentA',
      tickets: ['scheduleTimezone'],
      createdHoursAgo: 628,
      dueHours: null,
      notes: [],
      github: { number: 4702 },
      doneAt: 96,
    },
    {
      key: 'retryIssue',
      title: '工作流 HTTP 请求失败后未按配置的次数重试',
      description:
        '工作流中的 HTTP 请求在对方接口超时时直接失败，配置的重试次数没有生效。复现条件：接口超过 30 秒未响应。',
      owner: 'admin',
      createdBy: 'agentB',
      tickets: ['webhookRetry'],
      createdHoursAgo: 24,
      dueHours: 48,
      notes: [],
      github: { number: 4755, lost: true, assignee: 'gu-ning' },
    },
    // Product work tracked on Linear: a request the administrator follows, and one the product team shipped.
    {
      key: 'auditExportLinear',
      title: '审计日志支持按时间范围批量导出',
      description:
        '审计日志页面目前只能逐页查看。增加按时间范围和操作类型筛选后一次导出为 CSV，大范围导出改为后台生成，完成后发通知下载。',
      owner: 'admin',
      createdBy: 'supervisor',
      tickets: ['auditExport'],
      createdHoursAgo: 210,
      dueHours: null,
      notes: [],
      linear: { number: 142, assignee: '周岩' },
    },
    {
      key: 'partnerFieldsLinear',
      title: '合作伙伴后台的客户资料增加行业和实施阶段字段',
      description:
        '合作伙伴需要按行业和实施阶段管理客户。客户资料增加“所属行业”和“实施阶段”两个字段，列表支持按这两个字段筛选。',
      owner: 'agentB',
      createdBy: 'agentB',
      tickets: ['partnerField'],
      createdHoursAgo: 190,
      dueHours: null,
      notes: [],
      linear: { number: 136 },
      doneAt: 120,
    },
    // Its issue was deleted on Linear, so it says its sync failed.
    {
      key: 'mesSyncLinear',
      title: '工单同步 ERP 的工作流在接口返回 504 后没有重试',
      description:
        '工作流调用 ERP 接口返回 504 时直接失败，配置的重试没有生效，漏同步的工单要人工补。排查重试条件，并补充接口超时场景的测试。',
      owner: 'agentA',
      createdBy: 'agentA',
      tickets: ['mesSync'],
      createdHoursAgo: 4,
      dueHours: 24,
      notes: [],
      linear: { number: 128, lost: true, assignee: '顾宁' },
    },
    // Engineering work tracked on Jira: one followed, the administrator's to own, one done, and one whose work item was
    // deleted.
    {
      key: 'dispatchSlowJira',
      title: '调度看板查询在数据量大时缺少索引，加载超过 30 秒',
      description:
        '调度看板按日期和车队筛选时全表扫描，早高峰数据量大时要 30 秒以上。为筛选条件补上复合索引，并把看板首屏改为分页加载。',
      owner: 'admin',
      createdBy: 'agentB',
      tickets: ['dispatchSlow'],
      createdHoursAgo: 20,
      dueHours: 30,
      notes: [],
      jira: { number: 305, assignee: '林浩' },
    },
    {
      key: 'peakTimeoutJira',
      title: '选课高峰期接口限流与扩容',
      description:
        '开学第一周选课接口并发过高导致超时。临时扩容应用实例，并为选课接口加上排队限流，避免再次雪崩。',
      owner: 'agentA',
      createdBy: 'agentA',
      tickets: ['peakTimeout'],
      createdHoursAgo: 7,
      dueHours: null,
      notes: [],
      jira: { number: 301, assignee: '周岩' },
      doneAt: 5,
    },
    {
      key: 'nightChangeJira',
      title: '夜间变更后工单接口返回 502 的排查',
      description:
        '夜间发布后，工单接口经网关转发时返回 502。排查网关的上游健康检查和超时配置，并在变更流程中加入接口冒烟检查。',
      owner: 'supervisor',
      createdBy: 'supervisor',
      tickets: ['nightChangeFailed'],
      createdHoursAgo: 2,
      dueHours: 12,
      notes: [],
      jira: { number: 299, lost: true },
    },
    // NocoBase's own engineering work, tracked on NocoBase Studio: one followed, one done, one whose issue was deleted
    // there, and the administrator's own.
    {
      key: 'agentStuckStudio',
      title: 'Agent 任务卡在“执行中”时超时并说明原因',
      description:
        'Agent 任务在 Runner 断线后一直停在“执行中”，页面上看不出原因。给任务加上无进展超时，超时后转为“阻塞”并写明是哪台 Runner、最后一次心跳在什么时候。',
      owner: 'agentB',
      createdBy: 'agentB',
      tickets: ['agentTaskStuck'],
      createdHoursAgo: 6,
      dueHours: 24,
      notes: [],
      studio: { number: 1386, assignee: '顾宁' },
    },
    {
      key: 'upgradeGateStudio',
      title: 'Core 升级任务的 PR 检查不通过时，说明原因和处理办法',
      description:
        'Core 升级任务的 PR 检查失败时只显示“未通过”。在任务页列出失败的检查和日志链接，并针对常见的迁移失败给出处理建议。',
      owner: 'agentA',
      createdBy: 'agentA',
      tickets: ['upgradeGate'],
      createdHoursAgo: 30,
      dueHours: null,
      notes: [],
      studio: { number: 1382, assignee: '林浩' },
      doneAt: 20,
    },
    {
      key: 'billingGapStudio',
      title: '用量记录补上模型服务商的重试调用，和账单对齐',
      description:
        '模型服务商对失败后重试的调用也计费，Studio 的用量记录只记了最后一次，月底对账差了 3 笔。重试的调用也要记入用量，并在用量页标出来。',
      owner: 'supervisor',
      createdBy: 'supervisor',
      tickets: ['billingReconcile'],
      createdHoursAgo: 10,
      dueHours: 48,
      notes: [],
      studio: { number: 1379, lost: true },
    },
    {
      key: 'runnerLogStudio',
      title: 'Agent 任务页能按时间筛选 Runner 日志并下载',
      description:
        '排查卡住的 Agent 任务时，要在几千行 Runner 日志里翻找断线前后的记录。在任务页按时间段筛选日志，并能下载筛选结果发给研发。',
      owner: 'admin',
      createdBy: 'agentB',
      tickets: ['agentTaskStuck'],
      createdHoursAgo: 4,
      dueHours: 36,
      notes: [],
      studio: { number: 1388, assignee: '周岩' },
    },
    // The administrator's own work, beside the tickets that go to them: due soon, overdue, under way and done.
    {
      key: 'adminTimeSync',
      title: '整理车间终端开启网络对时的配置说明，发给恒通 IT',
      description:
        '三号基地新终端没有开启网络对时，时间差了十几分钟，登录凭证一签发就被判为过期。整理 Windows 与安卓终端统一开启对时的步骤，附上校验方法，发给恒通 IT 批量配置。',
      owner: 'admin',
      createdBy: 'supervisor',
      tickets: ['terminalLogin'],
      createdHoursAgo: 2,
      dueHours: 20,
      notes: [
        {
          at: 0.5,
          text: '安卓终端在“设置 → 日期和时间”里打开自动同步即可；Windows 终端要确认时间服务器能访问。',
        },
        {
          at: 1,
          by: 'agentA',
          text: '恒通有一批终端在内网，连不上公网的时间服务器，需要他们 IT 指定内网的 NTP 服务器。',
        },
      ],
    },
    {
      key: 'adminMigration',
      title: '查清华信历史工单导入卡在 60% 的原因',
      description:
        '华信在 NocoBase 3 上重建了工单系统，历史工单数据导入停在 60%，旧系统下个月下线。查清是附件表过大还是导入任务超时，给出续跑方案。',
      owner: 'admin',
      createdBy: 'supervisor',
      // The same migration the customer asked about long before: one task, both of its tickets.
      tickets: ['dataMigration', 'migrationPlan'],
      createdHoursAgo: 30,
      dueHours: -6,
      notes: [
        {
          at: 3,
          text: '导入日志在附件表处中断，单次批量写入超过了数据库连接的超时时间。',
        },
        {
          at: 8,
          by: 'supervisor',
          text: '客户问能不能不等新机器，先在现有机器上分批跑，帮忙评估一下。',
        },
        {
          at: 20,
          text: '准备把批量大小从 5000 调到 500 后续跑，等客户的新机器到位再执行。',
        },
        {
          at: 24,
          by: 'agentA',
          text: '现有机器只有 8G 内存，批量调小后能跑，但要七八个小时，还是建议等新机器。',
        },
      ],
    },
    {
      key: 'adminGpsRelease',
      title: '确认司机端定位修复的发布时间，通知云帆',
      description:
        '定位偏差的修复已进入测试，两款机型的误差降到 50 米以内。和研发确认发布窗口，发布后通知云帆的司机统一升级移动端。',
      owner: 'admin',
      createdBy: 'admin',
      tickets: ['gpsDrift'],
      createdHoursAgo: 48,
      dueHours: null,
      notes: [
        {
          at: 10,
          text: '研发预计下周二随补丁版本发布。',
        },
        {
          at: 20,
          by: 'agentB',
          text: '@{supervisor} 云帆的陈总催得比较紧，补丁发布当天能不能安排人跟一下他们的回归？',
        },
        {
          at: 22,
          by: 'supervisor',
          text: '可以，发布当天我来跟。',
        },
      ],
    },
    {
      key: 'adminComplianceTemplate',
      title: '整理第三季度系统巡检报告模板',
      description:
        '康瑞医疗按服务协议申请第三季度巡检报告。把巡检项、结果和整改建议整理成模板，以后每季度直接套用。',
      owner: 'admin',
      createdBy: 'supervisor',
      tickets: ['complianceReport'],
      createdHoursAgo: 255,
      dueHours: null,
      notes: [
        {
          at: 6,
          by: 'agentA',
          text: '客户希望报告里加上备份恢复演练的结果，模板里留一节。',
        },
        {
          at: 18,
          text: '模板已整理好，第三季度报告已发给客户。',
        },
      ],
      doneAt: 20,
    },
    {
      key: 'adminNightChange',
      title: '复盘华信夜间变更后工单接口 502 的原因',
      description:
        '华信昨晚在变更窗口升级 Core 后，工单接口一直返回 502。查清是新版本启动失败还是反向代理配置的问题，写一份变更复盘，附上以后升级前的检查项。',
      owner: 'admin',
      createdBy: 'supervisor',
      tickets: ['nightChangeFailed'],
      createdHoursAgo: 2,
      dueHours: 22,
      notes: [
        {
          at: 0.5,
          by: 'agentB',
          text: '华信的变更窗口是凌晨两点到三点，502 从两点十分开始，和网关重启的时间对得上。',
        },
        {
          at: 1.5,
          by: 'supervisor',
          text: '@{agentB} 把网关和应用的日志时间线对一下，复盘里写清楚先后顺序。',
        },
      ],
    },
    {
      key: 'adminKingdee',
      title: '评估金蝶云星空的对接方案，整理成帮助文章',
      description:
        '金禾想在租赁合同审批通过后自动生成金蝶云星空的应收单。评估在合同工作流里用自动处理调用金蝶开放接口的做法，确认鉴权方式、超时和失败重试，整理成帮助文章，知识库里还没有这一篇。',
      owner: 'admin',
      createdBy: 'admin',
      tickets: ['kingdeeErp'],
      createdHoursAgo: 8,
      dueHours: null,
      notes: [
        {
          at: 3,
          text: '金蝶开放平台用应用签名鉴权，需要客户在金蝶后台先创建第三方应用。',
        },
        {
          at: 5,
          by: 'agentA',
          text: '金蝶接口有调用频率限制，批量生成应收单时要分批，帮助文章里最好提醒一句。',
        },
      ],
    },
    {
      key: 'adminDrawingUpload',
      title: '验证中建 200 MB 以上图纸的上传',
      description:
        '中建反馈超过 200 MB 的施工图纸上传到 90% 就报错。核对反向代理的请求体上限和上传超时，在测试环境用同样大小的文件验证通过后，给客户调整步骤。',
      owner: 'admin',
      createdBy: 'supervisor',
      tickets: ['drawingUpload'],
      createdHoursAgo: 6,
      dueHours: -1,
      notes: [
        {
          at: 2,
          text: '客户的 Nginx 把 client_max_body_size 设成了 200m，需要调大并延长读取超时。',
        },
        {
          at: 3,
          by: 'agentB',
          text: '除了 Nginx，对象存储那边单个分片的大小也要确认一下。',
        },
      ],
    },
    {
      key: 'adminWebhookRetry',
      title: '给鼎信的推送流程配置失败重试，补推漏掉的数据',
      description:
        '客户接口偶发超时，工作流推送这一步的自动处理失败后没有重试，漏推了几笔数据。配置超时、重试次数和间隔，并按执行记录补推失败的那几笔。',
      owner: 'admin',
      createdBy: 'agentB',
      tickets: ['webhookRetry'],
      createdHoursAgo: 26,
      dueHours: 4,
      notes: [
        {
          at: 2,
          text: '已给推送的自动处理配置重试：共 3 次，间隔从 1 分钟起，已部署。',
        },
        {
          at: 8,
          text: '漏推的 7 笔已列出，等客户确认补推范围。',
        },
        {
          at: 12,
          by: 'agentB',
          text: '客户确认 7 笔都要补推，我今晚手动触发一遍。',
        },
      ],
    },
    {
      key: 'adminScheduleTimezone',
      title: '给华信的定时任务写明东八区时区，核对下次执行时间',
      description:
        '定时任务比设置的时间晚了 8 小时：计划没有写时区，按默认的 UTC 执行。在每个计划里写明 Asia/Shanghai，部署后在任务管理页核对所有定时任务的下次执行时间。',
      owner: 'admin',
      createdBy: 'agentA',
      tickets: ['scheduleTimezone'],
      createdHoursAgo: 630,
      dueHours: null,
      notes: [
        {
          at: 2,
          by: 'agentA',
          text: '华信服务器的时区是 UTC，计划里没写时区的都按 UTC 算了，所以早了 8 个小时。',
        },
        {
          at: 10,
          text: '12 个计划都已写明 Asia/Shanghai，部署后下次执行时间都已对上。',
        },
      ],
      doneAt: 12,
    },
    {
      key: 'adminLdap',
      title: '调整康瑞 LDAP 同步，停用离职员工的账号',
      description:
        'LDAP 同步只新增和更新账号，没有处理目录里已禁用的用户。调整同步规则，让目录中禁用的用户同步后在系统里也被停用。',
      owner: 'admin',
      createdBy: 'agentA',
      tickets: ['ldapDisabled'],
      createdHoursAgo: 590,
      dueHours: null,
      notes: [
        {
          at: 6,
          by: 'supervisor',
          text: '@{agentA} 停用前先导一份名单给客户确认，别误停在职的人。',
        },
        {
          at: 20,
          text: '同步规则已调整，17 个离职账号已停用，客户已确认。',
        },
      ],
      doneAt: 24,
    },
    {
      key: 'adminOfflineUpgrade',
      title: '整理内网环境的离线升级步骤',
      description:
        '中建的内网环境下载不了依赖和商业插件。整理在能联网的构建机上构建镜像、docker save 导出、拷入内网 docker load 后升级的完整步骤，写成内部手册。',
      owner: 'admin',
      createdBy: 'admin',
      tickets: ['offlineUpgrade'],
      createdHoursAgo: 690,
      dueHours: null,
      notes: [
        {
          at: 10,
          by: 'agentB',
          text: '内网拉不了镜像，手册里要写上提前导出镜像包再拷进去的步骤。',
        },
        {
          at: 30,
          text: '手册已写好，客户按步骤完成了升级。',
        },
      ],
      doneAt: 40,
    },
    {
      key: 'adminMigrationPlan',
      title: '给华信出 NocoBase 2 迁到 3 的迁移方案',
      description:
        '华信计划把工单系统从 NocoBase 2 迁到 3。梳理在 3 上重建数据表、页面和工作流的范围，以及业务数据和附件的导入顺序，评估停机时间，出一份方案和排期。',
      owner: 'admin',
      createdBy: 'supervisor',
      tickets: ['migrationPlan'],
      createdHoursAgo: 990,
      dueHours: null,
      notes: [
        {
          at: 8,
          by: 'agentA',
          text: 'NocoBase 2 里在界面上配的数据表和工作流，到 3 里都要写成应用代码，方案里要单独列一节。',
        },
        {
          at: 24,
          text: '方案已发给客户：先在测试环境重建应用并演练导入，再切换正式环境。',
        },
      ],
      doneAt: 30,
    },
    {
      key: 'adminV2License',
      title: '核对华信 NocoBase 2 企业版的升级期',
      description:
        '华信是 NocoBase 2 企业版用户，想直接用 NocoBase 3。核对其升级期是否还在有效期内，确认后为客户开通 NocoBase 3 的访问凭证。',
      owner: 'admin',
      createdBy: 'agentA',
      tickets: ['v2License'],
      createdHoursAgo: 320,
      dueHours: null,
      notes: [
        {
          at: 2,
          by: 'supervisor',
          text: '@{agentA} 升级期以授权记录为准，查到后把截止日期一起告诉客户。',
        },
        {
          at: 4,
          text: '升级期到明年 3 月，可以直接使用 NocoBase 3，已回复客户。',
        },
      ],
      doneAt: 6,
    },
    // One task for the same question from two companies.
    {
      key: 'adminAuditLogGuide',
      title: '整理审计日志导出与排查说明',
      description:
        '康瑞要导出一年的审计日志，鼎信导出的审计日志中间缺了几天。两家问的都是审计日志的导出：整理按时间段分批导出的方法，以及日志缺失时先查保留期和清理任务的排查步骤，发给两家客户。',
      owner: 'admin',
      createdBy: 'agentB',
      tickets: ['auditExport', 'logExportGap'],
      createdHoursAgo: 210,
      dueHours: null,
      notes: [
        {
          at: 8,
          by: 'supervisor',
          text: '@{agentB} 鼎信和康瑞问的是同一件事，说明写成一份发给两家就行。',
        },
        {
          at: 20,
          text: '鼎信缺的几天正好是清理任务把保留期设成 30 天的那段时间，说明已发给两家客户。',
        },
      ],
      doneAt: 30,
    },
  ],
  // The knowledge base: the commercial questions the documentation does not answer (editions, support expiry, moving
  // from NocoBase 2, resale, offline delivery) in the help space, as the website and the license state them; the
  // team's runbooks and rules in the internal one. How-tos are answered from the documentation (`sources` below), and
  // nothing covers connecting a Kingdee ERP, which is the gap. Anything the website does not state says it decides.
  // What a real run of the shipped grouping skill found among these tickets (deepseek-flash, 2026-11-16): the three
  // companies' scheduled workflows firing twice are one fault. One of the three is linked to the task that fixes it,
  // which the other two see on their cards and may link to.
  groupings: [
    {
      hoursAgo: 29.5,
      theme: 'Core 升级后定时任务重复触发',
      reason:
        '三家客户在升级 Core 后，同一计划时间的定时任务重复执行，出现营业日报、逾期提醒邮件和巡检工单重复生成或发送。',
      tickets: [
        'scheduleTwiceJinhe',
        'scheduleTwiceLvyuan',
        'scheduleTwiceYuelai',
      ],
      model: 'deepseek/deepseek-flash',
    },
  ],
  articles: [
    {
      key: 'editions',
      space: 'help',
      title: 'NocoBase 3 的版本与购买方式',
      content: `NocoBase 3 由三部分组成：开源免费的 **NocoBase Core**（应用底座）、商业的 **NocoBase Studio**（人与 Agent 协同开发的治理平台），以及开源免费的 **Solution**（基于 Core 构建、内置业务 Agent 的业务应用，例如 NocoCRM、NocoITAM）。

## 版本

| 版本 | 价格 | 说明 |
| --- | --- | --- |
| 社区版 | 免费 | 包含 Core 全部基础能力、项目脚手架与开发技能，以及全部 Solution 应用和其中的业务 Agent；可用于生产和商业交付，提供文档与社区支持 |
| 专业版 | ¥50,000，一次买断 | 增加 Studio（调度 Agent 团队、合并前检查评审与人工验收、技能、知识库和项目记忆、手机上提需求和验收）、Core 商业插件（高级审批、信创数据库、企业 SSO），以及由 NocoBase 团队完成的一次部署服务；含 1 年升级与技术支持，首次响应不超过 12 小时 |
| 企业版 | 联系销售报价，一次买断 | 在专业版基础上增加质量计划（内置 8 种测试方式）、部署审批与成本控制、集群与高可用、多租户和多应用架构、审计日志、离线交付；含 1 年优先支持，首次响应不超过 4 小时，以及 3 天的部署、培训和实施服务 |

商业版是一次付费的永久授权，没有年费。Studio 不单独销售，只包含在专业版和企业版中。服务器、大模型和 Coding Agent 由客户自行选择并直接付费。

## 怎么选

只需要用 Studio 开发和交付，选专业版；需要集群与高可用、多租户、审计日志、离线交付，或者质量计划、部署审批、成本控制，选企业版。

## 购买与试用

价格和权益以官网为准。Studio 的镜像和访问授权需要联系 NocoBase 获取；想先试用或了解企业版报价，请联系销售。社区版可以直接免费开始使用。

详见官方网站：[版本与价格](https://www.nocobase.com/zh-CN/pricing/)`,
    },
    {
      key: 'supportExpiry',
      space: 'help',
      title: '升级与技术支持到期后怎么办',
      content: `商业版授权永久有效，一次付费，没有年费，不会过期。购买时包含 1 年的升级与技术支持（企业版为优先支持）。

## 到期后

- 系统照常运行，已有功能不受影响。
- 不再获得之后发布的新版本，也不再享有购买时包含的技术支持。
- 想继续获得新版本和技术支持，可以随时单独购买升级和支持服务，不要求连续购买。

在升级与技术支持有效期内，除了升级自己的系统，也可以升级交付给客户的应用中的商业插件；到期后这一项同样需要续购后才能继续。

## 续购期间出现问题

续购流程未完成时，可以先提交工单说明情况，我们会告知可提供的支持方式和费用。

具体条款以官网和购买合同为准。

详见官方网站：[版本与价格](https://www.nocobase.com/zh-CN/pricing/)、[许可协议](https://www.nocobase.com/zh-CN/license/)`,
    },
    {
      key: 'v2ToV3',
      space: 'help',
      title: 'NocoBase 2 商业版用户如何使用 NocoBase 3',
      content: `- NocoBase 2 的专业版或企业版用户，只要还在升级有效期内，就可以直接使用 NocoBase 3，不用重新购买。标准版不包含在内。
- NocoBase 2.x 和 3.x 会长期并行维护，可以按自己的节奏迁移。
- 在 NocoBase 3 上使用商业功能（例如 Studio、商业插件）需要的访问授权，请提交工单或联系我们获取。

## 迁移前要知道

NocoBase 2 的表、页面、权限和工作流是保存在数据库里的配置；NocoBase 3 里它们都是代码，放在你自己的仓库里，由 Agent 编写。所以两者不能直接升级：迁到 3 相当于在 3 上重新开发这个应用，再把业务数据导入。官方的迁移方法和工具尚在整理中，发布后以官方文档为准。

## 迁移建议

1. 先对照官方的功能对应关系，确认每项功能在 3 中由哪个插件或代码实现，例如工作流改为写在代码里的流程，审批使用商业版审批插件。
2. 在测试环境里用 3 重新搭建应用，让 Agent 按原系统的表结构写迁移文件、实现页面和权限。
3. 在测试环境演练业务数据和附件的导入，附件量大时分批进行。
4. 切换安排在变更窗口，最后导入增量数据；导入前后都做完整备份。

是否在升级有效期内，以官网说明和购买记录为准。

详见官方文档：[NocoBase 2 与 NocoBase 3](https://docs.nocobase.com/zh-CN/faq/from-v2/)`,
    },
    {
      key: 'resale',
      space: 'help',
      title: '用商业版构建的应用能否销售给客户',
      content: `- 使用专业版或企业版开发的业务应用，可以出售给任意数量的客户，不需要向 NocoBase 支付额外费用；应用数量、客户数、用户数和 Agent 数量也不受限制。
- 可以把开发好的应用连同其中用到的商业插件部署到客户的服务器上，或者托管后以服务方式提供给客户使用，这不需要另外购买授权。
- 客户只能在交付给他的应用里使用这些商业插件；客户可以自己或委托他人继续开发这个应用。
- 不能把专业版、企业版本身分发给未获授权的公司，也不能把授权的许可密钥、访问令牌交给客户用于运行交付应用以外的用途。
- Studio 不单独销售，只包含在专业版和企业版中，仅供持有授权的公司在自己的服务器上使用；不能为客户部署 Studio，也不能以托管等任何形式提供给客户。客户的人员可以在你的 Studio 里参与需求确认和验收，但不能用它开发自己的项目。
- 客户想自己使用 Studio，需要自行购买专业版或企业版，可以向 NocoBase 或其代理商购买。

具体以授权协议和官网为准。

详见官方网站：[许可协议](https://www.nocobase.com/zh-CN/license/)、[版本与价格](https://www.nocobase.com/zh-CN/pricing/)`,
    },
    {
      key: 'offlineDelivery',
      space: 'help',
      title: '内网（离线）环境的部署、升级与授权激活',
      content: `企业版支持在纯内网（离线）环境中部署和升级。下面说明内网里怎样拿到要运行的程序，以及授权怎样激活。

## 部署和升级

NocoBase 3 的应用镜像或部署包，是用你自己的应用源码构建的。插件和依赖在构建时一起打进去，服务器上不需要再联网下载。

1. 在一台能联网的构建机上准备源码和依赖。用到商业插件或商业数据库驱动的，按授权交付说明取得私有仓库地址和访问令牌后安装。
2. 构建：
   - Docker：\`docker build -t my-app:<版本> .\`，再用 \`docker save -o my-app.tar my-app:<版本>\` 导出镜像文件。
   - PM2（app-installer）：\`pnpm build --target linux-x64 --node-version 24 --tar\`，得到部署包 \`storage/exports/dist.tar.gz\`。
3. 把文件拷入内网后核对校验值，确认文件完整。
4. 导入并部署：
   - Docker：\`docker load -i my-app.tar\`，或推送到内网的镜像仓库，再把 compose 文件里的镜像改为新标签或内网仓库地址。
   - PM2：服务器需要能从内网的 npm 镜像源获取 \`@nocobase/app-installer\`，再用它安装或升级部署包。
5. 升级时，先按官方文档[升级 NocoBase Core](https://docs.nocobase.com/zh-CN/guides/upgrade-core/)升级源码并验证，再按上面的方式发布新版本，发布前做好完整备份。

Studio 的镜像由我们按交付说明提供；离线交付时，用 \`docker load -i <镜像包>\` 导入。

## 授权激活

离线环境的授权激活方式，以授权交付说明为准。生产环境不能联网时，请提前联系技术支持，确认激活需要提供的信息。更换服务器或迁移环境前，也请先联系技术支持，确认是否需要重新激活。

详见官方文档：[使用 Docker 部署](https://docs.nocobase.com/zh-CN/core/tutorials/deploy-with-docker/)`,
    },
    // The team's own.
    {
      key: 'refundPolicy',
      space: 'internal',
      title: '退款审批规定',
      content: `## 适用

重复付款、未使用的服务（培训名额、未开始的服务）、按服务协议的补偿。

## 审批权限

- 1000 元及以下：支持主管审批。
- **超过 1000 元：必须经财务审批**，支持主管先审，财务复核到账记录后再批准。
- 授权一经开通使用不退款；未开通的重复购买可以退。

## 流程

1. 核对订单、付款记录和授权开通情况，在工单里写内部备注。
2. 发起退款审批，写明金额、原因和原支付方式。
3. 审批通过前，不向客户承诺退款时间和金额；只说“正在核对、审批后告知”。
4. 审批通过后由财务原路退回，一般 5 个工作日内到账，再回复客户。
5. 补偿可以选择从下次续购费用中抵扣，同样走审批。`,
    },
    {
      key: 'discountPolicy',
      space: 'internal',
      title: '折扣权限与报价规则',
      content: `- 一线支持没有折扣权限，不在工单里承诺任何折扣。可以说“会提交申请，审批后答复”。
- 官网价格以官网为准，报参考价时按官网价报。
- 合作伙伴：按合作伙伴政策，最多八五折，支持主管审批。
- 多套部署或老客户增购：九折以内支持主管审批；超过九折、或与合作伙伴折扣叠加，需要销售总监审批。
- 企业版按需报价，报价单由销售出具，折扣同样走审批。
- 审批时写明：客户、版本、套数、原价、申请折扣后的金额、理由。`,
    },
    {
      key: 'extensionPolicy',
      space: 'internal',
      title: '升级与技术支持延期规定',
      content: `客户续购流程来不及时，可以申请临时顺延升级与技术支持。

- 顺延最长 30 天，每个客户每年一次。
- 条件：客户已确认续购意向（有采购申请、合同在审或报价已确认）。
- 已经到期超过 30 天的不顺延，按续购处理；续购期间的问题按单次支持收费。
- 审批：支持主管。超过 30 天或第二次申请，需要销售总监审批。
- 审批通过前不向客户承诺顺延，回复时说明“已提交申请，审批后告知”。`,
    },
    {
      key: 'onsitePolicy',
      space: 'internal',
      title: '现场服务与培训收费标准',
      content: `## 购买时包含的服务

- 专业版：一次部署服务，远程完成。
- 企业版：3 天服务，用于部署、培训、实施，可以现场或远程。

## 超出部分

- 现场服务和现场培训：3000 元/人·天，差旅实报实销，至少提前 10 个工作日预约。
- 远程培训：1500 元/半天。
- 超出购买范围的服务都要走“超范围服务”审批，写明天数、地点、人数和费用；审批通过前不向客户承诺排期。`,
    },
    {
      key: 'scheduleIncident',
      space: 'internal',
      title: '事故手册：Core 升级后定时任务重复触发',
      content: `## 现象

升级到最新的 Core 后，定时任务在同一计划时间触发两次：提醒邮件发两封、日报发两遍、定时生成的工单多一份。客户的说法各不相同，注意识别是同一个问题。

## 判断

1. 请客户提供任务管理页的触发记录截图：同一计划时间两条记录，时间只差几毫秒。
2. 确认是单实例部署（多实例部署先确认各实例共用 Redis 执行后端，再另行排查）。
3. 确认是最近一次 Core 升级后才出现。

## 处理

1. 把工单关联到研发任务“排查 Core 升级后定时任务重复触发”，不要各自新建任务。
2. 告诉客户临时办法：让开发者在任务执行时先检查，同一计划时间已处理过的就跳过。
3. 协助清理重复数据：按创建时间和业务字段筛选后批量删除；重复发出的邮件向客户说明原因。
4. 补丁发布后，通知所有关联工单的客户升级，并确认不再重复。

## 对外口径

确认是版本问题后可以说明“已定位、研发在修复”，不承诺具体修复时间，以研发任务里的计划为准。`,
    },
    {
      key: 'workflowBacklog',
      space: 'internal',
      title: '排查手册：工作流执行积压与失败',
      content: `1. 看流程管理里的执行记录：失败的步骤、报错、开始和结束时间。
2. 积压：检查异步执行的并发设置和工作进程数量，大促等高峰提前调高。
3. 调用外部接口失败：区分对方超时（504）、对方拒绝（4xx）和签名错误；检查这一步自动处理的超时和重试配置，从 NocoBase 2 重做的工作流重点检查是否漏了重试。
4. 补数据：原因排除后，在流程管理里按时间段筛选失败执行重新执行；对方已处理成功、只是后续受阻的选择继续执行，避免重复推送；完成后与对方系统核对数量。
5. 流程里的条件过滤掉数据：检查条件引用的字段和映射表（新门店、新设备经常漏登记）。`,
    },
    {
      key: 'upgradeFailure',
      space: 'internal',
      title: '排查手册：升级后容器起不来、迁移报错或 502',
      content: `1. **先要日志**：应用容器启动日志里的迁移报错和堆栈。
2. 迁移报错：多为自研插件或手工改过的表结构与新版本冲突。记录报错的表和字段，提给研发；需要恢复业务时按回滚流程处理（镜像和数据库备份一起回退）。
3. 容器反复重启：检查环境变量是否齐全、数据库能否连接、磁盘是否已满。
4. 升级后 502：应用本身正常但代理报错，多半是监听端口或路径变了，客户反向代理的上游没有同步修改。
5. 插件报错：对照发布说明里的插件接口调整，告诉客户修改方法；使用 Studio 的客户可以让 Agent 修改后通过合并前检查。
6. 客户没有升级前备份时，不要指导客户自行回滚，升级给主管评估。`,
    },
    {
      key: 'ssoTroubleshooting',
      space: 'internal',
      title: '排查手册：企业 SSO 登录失败',
      content: `- **redirect_uri 不合法**（企业微信、飞书、钉钉）：回调域名和可信域名不完全一致，常见是少了子域名或带了端口；回调地址由 app.publicOrigin 生成，也要核对它。
- **账号未绑定**：server/config/auth.ts 里关闭了首次登录自动创建账号，这个外部账号又没有关联到已有用户。
- **LDAP 登录失败**：先用绑定账号测试连接，再检查用户搜索范围和登录名属性；离职用户不会自动停用，需要客户在用户管理里停用，或加定时任务同步。
- **SAML**：核对实体 ID、回调地址和证书是否过期。
- 登录方式由开发者写在 server/config/auth.ts 里，认证插件内置，不分版本；先确认客户的应用是否已接入这种登录方式。`,
    },
    {
      key: 'largeTable',
      space: 'internal',
      title: '排查手册：大表页面慢',
      content: `1. 问清楚：哪个页面、哪张表、数据量、默认筛选和排序、什么时段慢。
2. 拿慢查询：主数据库看慢查询日志；外部数据源请客户 DBA 提供。
3. 常见原因：按没有索引的字段筛选或排序；默认按关联字段排序；列表页一次加载太多列和关联数据；自动刷新太频繁。
4. 处理：给常用筛选和排序字段加索引（会锁表的安排在变更窗口）；默认排序改为有索引的字段；减少默认加载的关联字段；调低自动刷新频率。
5. 高峰期整体超时：检查容器资源和数据库连接池，评估只读副本和多实例部署（集群与高可用是企业版功能）。`,
    },
    {
      key: 'expiredCustomers',
      space: 'internal',
      title: '升级与支持到期客户的处理口径',
      content: `- 先说明授权永久有效，系统可以继续使用。
- 到期后的问题，默认按单次支持处理并说明收费；免费支持需要走超范围服务审批。
- 客户续购流程在走、即将到期的，可以按《升级与技术支持延期规定》申请顺延。
- 影响生产的严重故障先响应、先止血，费用事后按审批结果处理，并在工单里写内部备注。`,
    },
    {
      key: 'licenseCheck',
      space: 'internal',
      title: '授权核对：重复购买、开通与多套部署',
      content: `- 重复购买：核对两笔订单、付款记录，以及授权是否已开通使用。未开通的那一笔按退款流程处理（超过 1000 元需财务审批）。
- 续购重复付款：服务期只按一笔延长，另一笔按退款流程处理。
- 多套部署：为客户交付的应用可以连同其中的商业插件部署到客户服务器或托管提供，不需要另买授权；客户要自己用 Studio 的，须自行购买，报价交给销售。
- 离线环境：商业插件和驱动在能联网的构建机上用私有仓库令牌安装，打进镜像或部署包后拷入内网；内网里不需要访问私有仓库。
- NocoBase 2 客户：专业版或企业版在升级有效期内可以直接使用 NocoBase 3（标准版不含），核对后为其开通 3 的访问凭证（NocoBase Pro token）。`,
    },
  ], // The vendor's own documentation, kept as an external document source: the dataset's how-to questions (backups,
  // rolling back an upgrade, field permissions, an external database) are answered from it.
  sources: [
    {
      key: 'nocobaseDocs',
      title: 'NocoBase 文档',
      url: 'https://docs.nocobase.com/',
      kind: 'sitemap',
      pathPrefix: '/zh-CN/',
      frequency: 'daily',
    },
  ],

  approvals: [
    {
      key: 'promoCompensation',
      ticket: 'promoSync',
      item: 'refund',
      amount: 3000,
      description:
        '大促开场时首次响应超出服务协议时限，影响 214 单，按服务协议补偿客户 3000 元，从下次续购费用中抵扣。',
      applicant: 'agentB',
      approver: 'supervisor',
      createdHoursAgo: 249,
      outcome: 'approved',
      submitAt: 0.2,
      decideAt: 3,
      comment: '同意，按服务协议补偿，后续请复盘大促期间的值班安排。',
    },
    {
      key: 'partnerDiscount',
      ticket: 'apiQuota',
      item: 'discount',
      amount: 42500,
      description:
        '鼎信为实施合作伙伴，为其客户项目采购专业版，申请在官网价 50,000 元基础上按合作伙伴八五折报价，即 42,500 元。',
      applicant: 'agentB',
      // The administrator's to decide: Approvals → Assigned to me is not empty.
      approver: 'admin',
      createdHoursAgo: 46,
      outcome: 'pending',
      submitAt: 0.1,
    },
    {
      key: 'outOfScopeSupport',
      ticket: 'scopeAfterExpiry',
      item: 'outOfScope',
      amount: null,
      description:
        '星禾的升级与技术支持已到期 15 天，续购合同在走流程，申请续购期间继续提供免费支持。',
      applicant: 'agentB',
      approver: 'admin',
      createdHoursAgo: 4.5,
      outcome: 'rejected',
      submitAt: 0.1,
      decideAt: 1,
      comment: '续购期间按单次支持收费处理，请先与客户确认续购时间。',
    },
    {
      key: 'licenseQuote',
      ticket: 'licenseQuota',
      item: 'other',
      amount: 15000,
      description:
        '恒通三号基地沿用现有企业版授权，独立部署需离线交付；按现场部署 5 人·天起草服务报价 15,000 元，待客户确认网络和发布方案后提交。',
      // The administrator's own: Created by me holds a draft and one waiting.
      applicant: 'admin',
      approver: 'supervisor',
      createdHoursAgo: 27,
      outcome: 'draft',
    },
    {
      key: 'moduleRefund',
      ticket: 'refundProcess',
      item: 'refund',
      amount: 800,
      description: '海川申请退还未参加的两期开发者培训费用，共 800 元。',
      applicant: 'agentB',
      approver: 'supervisor',
      createdHoursAgo: 228,
      outcome: 'withdrawn',
      submitAt: 0.2,
      decideAt: 1,
    },
    {
      key: 'outageExtension',
      ticket: 'mesSync',
      item: 'extendService',
      amount: null,
      description:
        '二号基地“工单下达后同步 ERP”的工作流中断约 5 小时，车间报工停摆。按服务协议，申请为恒通延长升级与技术支持服务期 1 个月。',
      applicant: 'admin',
      approver: 'supervisor',
      createdHoursAgo: 3,
      outcome: 'pending',
      submitAt: 0.2,
    },
    // More for the administrator to decide: two waiting, two decided, one withdrawn before they did.
    {
      key: 'usageRefund',
      ticket: 'billingReconcile',
      item: 'refund',
      amount: 126,
      description:
        '核对后确认 Studio 多计了 3 笔模型调用，均为服务商重试时重复记账，申请退还恒通多收的 126 元。',
      applicant: 'agentA',
      approver: 'admin',
      createdHoursAgo: 1,
      outcome: 'pending',
      submitAt: 0.1,
    },
    {
      key: 'nightChangeExtension',
      ticket: 'nightChangeFailed',
      item: 'extendService',
      amount: null,
      description:
        '华信昨晚变更窗口升级后工单接口中断约 4 小时，原因是我们提供的升级说明漏了一步。按服务协议申请延长服务期 2 周。',
      applicant: 'agentA',
      approver: 'admin',
      createdHoursAgo: 2,
      outcome: 'pending',
      submitAt: 0.3,
    },
    {
      key: 'sandboxCertRenewal',
      ticket: 'sandboxCert',
      item: 'outOfScope',
      amount: null,
      description:
        '鼎信的合作伙伴演示环境不在服务范围内，但证书过期让客户演示全部中断。申请这次免费代为续签证书，并协助配置自动续签。',
      applicant: 'agentB',
      approver: 'admin',
      createdHoursAgo: 189,
      outcome: 'approved',
      submitAt: 0.1,
      decideAt: 0.5,
      comment:
        '同意，按合作伙伴支持处理。请提醒鼎信把自动续签配好，下次不再代办。',
    },
    {
      key: 'migrationAssist',
      ticket: 'dataMigration',
      item: 'outOfScope',
      amount: 6000,
      description:
        '华信历史工单从 NocoBase 2 迁到 3 的数据量超出标准迁移支持，旧系统下月下线。申请安排 2 人·天远程协助完成迁移，按 6,000 元计入服务费。',
      applicant: 'agentA',
      approver: 'admin',
      createdHoursAgo: 118,
      outcome: 'approved',
      submitAt: 0.4,
      decideAt: 5,
      comment: '同意，优先保证下月下线前完成。迁移脚本整理后放进知识库。',
    },
    {
      key: 'offlinePackage',
      ticket: 'offlineUpgrade',
      item: 'outOfScope',
      amount: 3000,
      description:
        '中建内网不能访问外网，申请为其单独制作一次离线升级包，含依赖和商业插件，按 1 人·天 3,000 元报价。',
      applicant: 'agentB',
      approver: 'admin',
      createdHoursAgo: 690,
      outcome: 'withdrawn',
      submitAt: 0.5,
      decideAt: 20,
    },
    // More the administrator asked for: one approved, one rejected.
    {
      key: 'auditLogExport',
      ticket: 'auditExport',
      item: 'other',
      amount: null,
      description:
        '康瑞内审需要一年的审计日志，页面导出逐页太慢。申请由运维从数据库一次性导出并加密发给客户。',
      applicant: 'admin',
      approver: 'supervisor',
      createdHoursAgo: 216,
      outcome: 'approved',
      submitAt: 0.2,
      decideAt: 2,
      comment: '同意。导出文件用客户提供的公钥加密，发送后删除本地副本。',
    },
    {
      key: 'onsiteInspection',
      ticket: 'complianceReport',
      item: 'other',
      amount: 2500,
      description:
        '康瑞希望第三季度巡检到现场做，申请安排 1 人·天现场巡检，费用 2,500 元由我们承担。',
      applicant: 'admin',
      approver: 'supervisor',
      createdHoursAgo: 255,
      outcome: 'rejected',
      submitAt: 0.3,
      decideAt: 4,
      comment: '服务协议只含远程巡检。现场巡检请按单次服务给客户报价。',
    },
    // The team's own, decided or waiting on the supervisor.
    {
      key: 'peakExtension',
      ticket: 'peakTimeout',
      item: 'extendService',
      amount: null,
      description:
        '清石选课高峰期间页面超时持续两天，影响全校选课。按服务协议申请延长服务期 1 个月。',
      applicant: 'agentA',
      approver: 'supervisor',
      createdHoursAgo: 6,
      outcome: 'pending',
      submitAt: 0.2,
    },
    {
      key: 'invoiceReissue',
      ticket: 'invoiceTitle',
      item: 'other',
      amount: null,
      description:
        '海川公司更名，上月发票已开具。申请作废原发票，按新名称重新开具，金额不变。',
      applicant: 'agentB',
      approver: 'supervisor',
      createdHoursAgo: 24,
      outcome: 'approved',
      submitAt: 0.1,
      decideAt: 1.5,
      comment: '同意，财务今天重开。请让客户寄回原发票或提供作废证明。',
    },
    {
      key: 'kingdeeQuote',
      ticket: 'kingdeeErp',
      item: 'other',
      amount: 18000,
      description:
        '金禾希望租赁合同审批通过后自动在金蝶云星空生成应收单，没有现成方案。按 6 人·天定制开发起草报价 18,000 元，待确认接口文档后提交。',
      applicant: 'agentA',
      approver: 'supervisor',
      createdHoursAgo: 8,
      outcome: 'draft',
    },
    {
      key: 'trainingMaterials',
      ticket: 'trainingSlides',
      item: 'other',
      amount: null,
      description:
        '鼎信想把上次合作伙伴培训的课件用于内部培训。课件含未公开的路线图，申请删去路线图后提供。',
      applicant: 'agentB',
      approver: 'supervisor',
      createdHoursAgo: 196,
      outcome: 'approved',
      submitAt: 0.2,
      decideAt: 3,
      comment: '同意，删去路线图那几页再发。',
    },
  ],
  slack: { botName: 'NocoBase Support', teamName: 'NocoBase Demo Workspace' },
  discord: { botName: 'NocoBase Demo Support' },
  apiClients: [
    {
      key: 'huaxinItsm',
      name: '华信 ITSM',
      company: 'huaxin',
      webhookUrl: 'https://itsm.huaxin.demo.example/hooks/nocobase-support',
    },
    {
      key: 'tongdaPortal',
      name: '通达经销商平台',
      company: 'tongda',
      webhookUrl: 'https://partner.tongda.demo.example/webhooks/support',
      // The one whose integration needs a look: a request refused, and a receiver that stopped answering.
      refusal: {
        hoursAgo: 26,
        operation: 'createTicket',
        status: 400,
        reason: 'CONTACT_NOT_FOUND',
        field: 'contactEmail',
      },
      lastDeliveryFailed: true,
    },
  ],
  feishu: { botName: 'NocoBase 技术支持' },
  relayedCustomer: '客户来电：{{text}}',
  formRequests: [
    {
      name: '刘洁',
      email: 'liujie@chuyun.example',
      company: '楚云物流',
      title: '想了解 NocoBase 能不能对接我们现有的 WMS',
      description:
        '我们是第三方物流公司，现在用自己开发的 WMS。想用 NocoBase 做客户自助查询，能不能直接读我们的 MySQL？需要什么版本？',
      hoursAgo: 5,
      state: 'pending',
    },
    {
      name: 'Kevin Wong',
      email: 'kevin@harbourline.example',
      company: 'Harbourline Logistics',
      title: 'Self-hosted NocoBase on Kubernetes: is HA supported?',
      description:
        'We plan to run NocoBase on our own Kubernetes cluster with three replicas. Is that supported, and which edition do we need?',
      hoursAgo: 30,
      state: 'pending',
    },
    {
      name: '推广',
      email: 'promo@seo-growth.example',
      title: '网站排名优化合作',
      description: '贵司官网关键词排名靠后，我们提供包月优化服务，七天见效。',
      hoursAgo: 52,
      state: 'ignored',
      decidedBy: 'agentA',
    },
  ],
  imGroups: [
    {
      key: 'kangruiDiscord',
      provider: 'discord',
      name: 'Kangrui Medical #support',
      external: true,
      topic: false,
      company: 'kangrui',
      members: ['zhaoxue'],
    },
    {
      key: 'huaxinDiscord',
      provider: 'discord',
      name: 'NocoBase Community #huaxin-support',
      external: true,
      topic: false,
      company: 'huaxin',
      members: ['caizhiqiang', 'fangjunjie'],
    },
    {
      key: 'yuelaiDiscord',
      provider: 'discord',
      name: 'NocoBase Community #yuelai-support',
      external: true,
      topic: false,
      company: 'yuelai',
      members: ['weiqiming'],
    },
    {
      key: 'prospectDiscord',
      provider: 'discord',
      name: 'Harbourline Logistics #support',
      external: true,
      topic: false,
      members: [],
      waiting: [
        {
          name: 'Alex Chen',
          text: 'Hello! Can you help us import our historical shipment data?',
          hoursAgo: 3,
        },
      ],
    },
    {
      key: 'haichuanSlack',
      provider: 'slack',
      name: 'ext-haichuan',
      external: true,
      topic: false,
      company: 'haichuan',
      members: ['luoting', 'handong', 'emily'],
    },
    {
      key: 'xingheSlack',
      provider: 'slack',
      name: 'xinghe-support',
      external: false,
      topic: false,
      company: 'xinghe',
      members: ['yangfan', 'hejing'],
    },
    {
      key: 'mingshiSlack',
      provider: 'slack',
      name: 'ext-mingshi',
      external: true,
      topic: false,
      members: [],
      waiting: [
        {
          name: '王敏',
          text: '你好，我们刚加入频道，想确认一下如何导入历史客户数据。',
          hoursAgo: 3,
        },
      ],
    },
    {
      key: 'zhongjianSupport',
      provider: 'feishu',
      name: '中建远航 × NocoBase 技术支持',
      external: true,
      topic: true,
      company: 'zhongjian',
      members: ['songjianhua', 'dumeiling', 'panzhiyong'],
    },
    {
      key: 'yunfanSupport',
      provider: 'feishu',
      name: '云帆物流 × NocoBase 技术支持',
      external: true,
      topic: true,
      company: 'yunfan',
      members: ['chensy', 'linxiao'],
    },
    {
      key: 'qingshiSupport',
      provider: 'feishu',
      name: '青石教育 · NocoBase 支持群',
      external: true,
      topic: false,
      company: 'qingshi',
      members: ['liuyang', 'huanglei'],
    },
    {
      key: 'huaxinOps',
      provider: 'feishu',
      name: '华信通信 · NocoBase 运维对接',
      external: true,
      topic: false,
      members: ['fangjunjie'],
      waiting: [
        {
          name: '方俊杰',
          text: '你好，测试环境今天升级到最新的 Core 之后，审批通过时抄送人收不到通知了，能帮忙看一下吗？',
          hoursAgo: 5,
        },
      ],
    },
  ],
  mailbox: {
    address: 'support@nocobase.demo.example',
    displayName: 'NocoBase Support',
    // A marketer a colleague set aside once, and its whole domain with it.
    ignoredSenders: ['@growth-seo.example'],
    // Signed by NocoBase Support in the two languages its customers write in most; the others are as shipped.
    acks: {
      'zh-CN':
        '您好，\n\n感谢您联系 NocoBase 技术支持。我们已收到您的邮件，并为此新建了工单 #{{number}}。\n\n我们会尽快处理，并通过邮件回复您。如需补充说明或附件，直接回复这封邮件即可，内容会加到同一个工单里。\n\n这是一封自动确认邮件。\n\n此致\nNocoBase 技术支持',
      'en-US':
        'Hello,\n\nThank you for contacting NocoBase Support. We have received your email and opened ticket #{{number}} for it.\n\nWe will look into it and reply to you by email. To add details or attachments, reply to this email and they will be added to the same ticket.\n\nThis is an automatic confirmation.\n\nBest regards,\nNocoBase Support',
    },
  },
  mails: [
    {
      key: 'newColleague',
      from: { name: '赵磊', address: 'zhaolei@hengtong.demo.example' },
      subject: '三期工厂的 Studio 账号怎么开通？',
      text: '你好，我是恒通三期工厂新来的 IT 负责人赵磊，接替周建国做 Studio 相关的工作。\n\n我们这边需要开 5 个 Studio 开发账号，请问是找你们开通，还是在后台自己加？另外以后的技术问题是不是直接发这个邮箱就可以？',
      receivedHoursAgo: 3,
      case: { kind: 'pending', reason: 'MAIL_SENDER_UNKNOWN' },
    },
    {
      key: 'prospect',
      from: { name: '孙婷', address: 'sunting@qingshan-foods.example' },
      subject: '企业版私有化部署报价咨询',
      text: '您好，我们是一家食品加工企业，正在评估用 NocoBase 3 搭建内部的质量追溯系统。\n\n想了解：\n1. 企业版私有化部署的报价；\n2. 是否包含上门实施；\n3. 试用怎么申请。\n\n谢谢！',
      receivedHoursAgo: 6,
      case: { kind: 'pending', reason: 'MAIL_SENDER_UNKNOWN' },
    },
    {
      key: 'formerEmployee',
      from: { name: '郑浩然', address: 'zhenghaoran@hengtong.demo.example' },
      subject: '之前的导出乱码问题想再请教一下',
      text: '你好，我是之前恒通的郑浩然，已经离职了，现在在新公司继续做 NocoBase 项目。\n\n新项目里表格导出 Excel 又遇到中文列名乱码，用的是 3.2 版本。请问之前那个补丁有没有包含在这个版本里？',
      receivedHoursAgo: 9,
      case: { kind: 'pending', reason: 'MAIL_CONTACT_INACTIVE' },
    },
    {
      key: 'closedReply',
      from: { name: '林晓', address: 'linxiao@yunfan.demo.example' },
      answers: 'bulkImport',
      text: '上次按你们说的改了模板，导入成功了。\n\n今天导入另外 20 个账号，又提示第 7 行格式错误，模板没动过，麻烦再帮忙看一下。',
      receivedHoursAgo: 4,
      case: { kind: 'pending', reason: 'MAIL_TICKET_CLOSED' },
    },
    {
      key: 'lostThread',
      from: { name: '陈思远', address: 'chensiyuan@yunfan.demo.example' },
      subject: 'Re: 续费报价',
      inReplyTo: 'elsewhere',
      text: '收到报价单，谢谢。\n\n请问如果明年改成三年期合同，折扣能否再申请一下？财务需要在月底前确认。',
      receivedHoursAgo: 20,
      case: { kind: 'pending', reason: 'MAIL_THREAD_NOT_FOUND' },
    },
    {
      key: 'twoTickets',
      from: { name: '吴敏', address: 'wumin@hengtong.demo.example' },
      answers: 'mesSync',
      inReplyTo: { ticket: 'excelEncoding' },
      text: '两件事合在一封里说：\n\n1. 二号基地的工单同步现在都恢复了，谢谢；\n2. 郑工之前提的导出乱码，我们新同事也遇到了，是不是同一个补丁就能解决？',
      receivedHoursAgo: 1.5,
      case: { kind: 'pending', reason: 'MAIL_THREAD_CONFLICT' },
    },
    {
      key: 'notOnTicket',
      from: { name: '钱丽', address: 'qianli@hengtong.demo.example' },
      // Copied to the ticket's own contact, who forwarded it to her, and to their IT manager.
      cc: [
        { name: '吴敏', address: 'wumin@hengtong.demo.example' },
        { name: '周建国', address: 'zhoujianguo@hengtong.demo.example' },
      ],
      answers: 'mesSync',
      text: '我是恒通计划部的钱丽，吴老师把这封邮件转给我了。\n\n剩下 12 张工单的物料编码已经核对完：9 张换成 ERP 里的新编码，3 张物料已停用不用再下发。麻烦按这个重新执行。',
      receivedHoursAgo: 1,
      case: { kind: 'pending', reason: 'MAIL_THREAD_FORBIDDEN' },
    },
    {
      key: 'bodyPending',
      from: { name: '高峰', address: 'gaofeng@dingxin.demo.example' },
      subject: '转发：凌晨定时任务失败告警',
      // No preview: over IMAP, as this mailbox would be, a preview is made only from a body that was downloaded.
      receivedHoursAgo: 0.5,
      case: { kind: 'retry', reason: 'MAIL_CONTENT_INCOMPLETE' },
    },
    {
      key: 'failed',
      from: { name: '徐楠', address: 'xunan@dingxin.demo.example' },
      // A colleague who is a contact, and a team mailbox that is none.
      cc: [
        { name: '高峰', address: 'gaofeng@dingxin.demo.example' },
        { name: '', address: 'it-ops@dingxin.demo.example' },
      ],
      subject: '配置新角色后部分用户看不到菜单',
      text: '我们给销售部配置了新的角色，但有 3 个用户登录后左侧菜单是空的，其他人正常。\n\n已经试过清缓存和重新登录，还是一样。',
      receivedHoursAgo: 2,
      case: { kind: 'retry', reason: 'MAIL_PROCESSING_FAILED' },
    },
    {
      key: 'autoReply',
      from: { name: '周建国', address: 'zhoujianguo@hengtong.demo.example' },
      subject: '自动回复：休假中',
      text: '您好，我本周休假，期间邮件可能无法及时回复。紧急事务请联系吴敏。',
      receivedHoursAgo: 26,
      case: { kind: 'filtered' },
    },
    {
      key: 'bounce',
      from: {
        name: 'Mail Delivery System',
        address: 'mailer-daemon@mail.demo.example',
      },
      subject: '退信：无法投递到 old-it@yunfan.demo.example',
      text: '您发送的邮件无法投递到以下地址：\n\nold-it@yunfan.demo.example\n\n原因：收件人地址不存在。',
      receivedHoursAgo: 30,
      case: { kind: 'filtered' },
    },
    {
      key: 'promotion',
      from: { name: '增长营销', address: 'hello@growth-seo.example' },
      subject: '让你的产品官网搜索排名提升 300%',
      text: '您好！我们专注 B2B 软件企业的搜索优化，已服务 200+ 客户。现在预约免费诊断，即送一份竞品关键词报告。',
      receivedHoursAgo: 40,
      case: { kind: 'ignored', hoursAgo: 39 },
    },
    {
      key: 'promotionAgain',
      from: { name: '增长营销', address: 'newsletter@growth-seo.example' },
      subject: '本周 B2B 软件增长案例精选',
      text: '本期精选 5 个 B2B 软件企业的增长案例：从官网改版到内容营销，看看他们如何在三个月内把线索量翻倍。',
      receivedHoursAgo: 6,
      case: { kind: 'blocked' },
    },
  ],
};

export default content;
