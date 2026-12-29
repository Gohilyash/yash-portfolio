// First content of a new site. After the first start, edit in /admin instead:
// changes here do not touch a site that already has a database.
const tool = (level, rows) => rows.map(([name, text]) => ({ name, level, text }));
const project = name => ({ name, about: '', role: '', work: '', tools: '', result: '', link: '' });
const build = (title, text, steps) => ({ title, status: 'planned', text, steps, link: '' });

export const SEED = {
  site: {
    name: 'Yash', tagline: 'IT infrastructure engineer in India, moving into DevOps.',
    footer: 'Yash, IT infrastructure engineer. Animated with GSAP.',
    title: 'Yash, IT infrastructure engineer',
    description: 'Projects, skills and DevOps lab builds by Yash, an IT infrastructure engineer in India.'
  },
  projects: { nav: 'Projects', heading: 'Projects I have worked on', intro: '', items: ['AJX', 'MSRDC', 'NDLS'].map(project) },
  infra: {
    nav: 'Infra', heading: 'I keep the systems people work on running',
    intro: 'Infrastructure comes first. DevOps is the same job with the manual steps written down as code.',
    items: [
      { title: 'Servers and virtual machines', text: 'Linux and Windows Server builds, patching, disk and memory checks, and VMware hosts kept inside their capacity.' },
      { title: 'Networks', text: 'VLANs, DNS, DHCP, VPN access and firewall rules, with a diagram that matches what is really plugged in.' },
      { title: 'Users and access', text: 'Active Directory, Microsoft 365 accounts, group policy, and access removed the day someone leaves.' },
      { title: 'Backup and recovery', text: 'Scheduled backups and restore tests, because a backup counts only after it has been restored.' }
    ],
    note: 'Sample duties, to be replaced with real experience.'
  },
  pipeline: {
    nav: 'Pipeline', heading: 'From a commit to a running service',
    intro: 'Scroll to push a change through. This is the delivery path I am learning to build and run.',
    items: [
      { title: 'Commit', text: 'Every change starts in Git, including servers and firewall rules.', code: 'git commit -m "Raise memory limit"\ngit push origin main' },
      { title: 'Build', text: 'GitHub Actions or Jenkins packs the app into a Docker image.', code: 'docker build -t shop:1.4.2 .' },
      { title: 'Scan', text: 'Trivy stops the pipeline when it finds a serious known vulnerability.', code: 'trivy image --severity HIGH,CRITICAL \\\n  --exit-code 1 shop:1.4.2' },
      { title: 'Provision', text: 'Terraform creates the cloud network and cluster the same way each time.', code: 'terraform plan -out=tfplan\nterraform apply tfplan' },
      { title: 'Deploy', text: 'Argo CD makes the Kubernetes cluster match what Git says.', code: 'argocd app sync shop\nkubectl rollout status deploy/shop' },
      { title: 'Watch', text: 'Prometheus collects the numbers, Grafana shows them, and an alert goes out before users call.', code: 'sum(rate(http_requests_total{status=~"5.."}[5m]))' }
    ]
  },
  stack: {
    nav: 'Stack', heading: 'The tools on my patch panel', intro: 'Select a port to see what the tool does.',
    using: 'Plugged in: I use these at work', learning: 'Half in: I am practising these', next: 'Open ports: these come next',
    items: [
      ...tool('using', [
        ['Linux', 'The operating system under most servers and nearly every container.'],
        ['Windows Server', 'Runs Active Directory, file shares and many office applications.'],
        ['VMware', 'Splits one physical server into many virtual machines.'],
        ['Networking', 'DNS, routing, VLANs and firewalls. Most outages need this first.'],
        ['Bash', 'Small scripts that turn a repeated Linux task into one command.'],
        ['PowerShell', 'The same idea for Windows, Microsoft 365 and Azure.'],
        ['Git', 'Keeps the history of every change and who made it.']]),
      ...tool('learning', [
        ['Google Cloud', 'Rented servers, storage and networks. This site is made to run on a Compute Engine VM.'],
        ['AWS', 'The same idea from Amazon. Start with EC2, S3, IAM and VPC.'],
        ['Azure', 'Microsoft cloud, a natural step from Active Directory and Windows Server.'],
        ['Docker', 'Packs an app with everything it needs, so it runs the same everywhere.'],
        ['Terraform', 'Describes cloud infrastructure in files, then creates it.'],
        ['Ansible', 'Configures many servers over SSH, with no agent to install.'],
        ['GitHub Actions', 'Builds, tests and deploys code whenever someone pushes.'],
        ['Jenkins', 'A long-serving automation server, still found in many companies.'],
        ['Python', 'For automation that has outgrown a shell script.']]),
      ...tool('next', [
        ['Kubernetes', 'Runs containers across many machines and replaces the ones that fail.'],
        ['Helm', 'Packages Kubernetes apps so they install with one command.'],
        ['Argo CD', 'Keeps a cluster matching the configuration stored in Git.'],
        ['Prometheus', 'Collects metrics from servers and apps, and evaluates alert rules.'],
        ['Grafana', 'Turns those metrics into dashboards people can read.'],
        ['OpenTelemetry', 'One standard way for apps to send traces, metrics and logs.'],
        ['Trivy', 'Scans container images and config files for known problems.'],
        ['Vault', 'Stores passwords and keys, so they stay out of code.']])
    ],
    note: 'Sample skill levels, to be corrected.'
  },
  lab: {
    nav: 'Lab', heading: 'Four builds that prove the skills', intro: 'Home-lab projects, in the order I will build them.',
    items: [
      build('Ship this website', 'Run this site in containers on a Google Cloud VM and test it on every push. Proves Git, Docker and CI.', 'GitHub, Actions, Docker image, GCP VM'),
      build('An office network, as code', 'Build a private network, a Linux server and a backup policy, then destroy and rebuild it. Proves Terraform and Ansible.', 'Terraform, VPC, Linux VM, Ansible setup'),
      build('A cluster that heals itself', 'Run an app on three nodes, switch one off and record how long recovery takes. Proves Kubernetes and GitOps.', 'Git, Argo CD, Kubernetes, Recovery test'),
      build('Alerts worth waking up for', 'Monitor the cluster, set useful thresholds and write the runbook for each alert. Proves observability.', 'Prometheus, Grafana, Alertmanager, Runbook')
    ]
  },
  contact: { nav: 'Contact', heading: 'Have a server that needs a home?', intro: '', email: '', github: '', linkedin: '', form: true, note: '' },
  look: {
    main: '#ffb700', dark: '#1c1650', accent: '#ff2f6d',
    sections: ['projects', 'infra', 'pipeline', 'stack', 'lab', 'contact'].map(id => ({ id, visible: true })), css: ''
  }
};
