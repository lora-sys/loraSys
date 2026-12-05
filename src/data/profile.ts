export { projects } from './projects'
export type { Link, Project } from './projects'

export const profile = {
  name: 'Lora',
  role: 'AI Agent Developer & Full-stack Engineer',
  location: "Xi'an, China",
  email: 'lorasys@outlook.com',
  summary: [
    '我是一名学生开发者，主要关注 AI Agent、全栈应用和 Agent 基础设施。比起只讨论概念，我更享受从产品设计、系统架构到开发验证，把大胆想法一步步做成可运行、可体验的产品。',
    '在学校实验室，我负责把研究想法转化为可用的软件系统，也参与项目规划、技术协作和开发规范建设；在黑客松与开源社区中，我持续通过公开项目、短反馈循环和协作验证自己的工程实现。长期希望构建能理解用户习惯、目标和工作方式，并持续演化的可靠智能体。'
  ],
  skills: [
    'TypeScript',
    'Python',
    'JavaScript',
    'Java',
    'Solidity',
    'Next.js',
    'React',
    'Astro',
    'Node.js',
    'PostgreSQL',
    'Tailwind CSS',
    'Docker',
    'AI Agents',
    'Web3'
  ],
  education: [
    {
      school: "Xi'an Mingde Institute of Technology",
      degree: "Bachelor's Degree of Computer Science",
      period: '2023.07 — 2027.07',
      href: 'https://www.mdit.edu.cn',
      logo: '/images/mingde.svg'
    }
  ],
  social: [
    ['GitHub', 'https://github.com/lora-sys', 'github-circle'],
    ['LinkedIn', 'https://www.linkedin.com/in/lora-sys/', 'linkedin'],
    ['X', 'https://x.com/MierPiter33280', 'x'],
    ['PeerList', 'https://peerlist.io/mierpiter', 'earth'],
    ['YouTube', 'https://www.youtube.com/@MierPiter33280', 'youtube'],
    ['Bilibili', 'https://space.bilibili.com/431821023', 'video'],
    ['Zhihu', 'https://www.zhihu.com/people/lorry-23-28-30', 'document'],
    ['Email', 'mailto:lorasys@outlook.com', 'email']
  ] as const
} as const

export const profileZh = {
  ...profile, role: 'AI Agent 开发者与全栈工程师', location: '中国西安',
  education: profile.education.map((item) => ({ ...item, school: '西安明德理工学院', degree: '计算机科学本科', period: '2023.07 至 2027.07' }))
}
