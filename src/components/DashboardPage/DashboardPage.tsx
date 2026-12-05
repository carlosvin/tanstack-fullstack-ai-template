import { BarChart, BarsList, DonutChart } from '@mantine/charts'
import { Badge, Card, Container, Group, Progress, SimpleGrid, Stack, Text, ThemeIcon, Title } from '@mantine/core'
import { CheckCircle, Circle, Clock, ListTodo, type LucideIcon } from 'lucide-react'
import styles from '@/components/DashboardPage/DashboardPage.module.css'
import { Link } from '@/components/Link/Link'
import { TASK_PRIORITIES, TASK_STATUSES } from '@/constants/options'
import type { Task, TaskPriority, TaskStatus } from '@/services/schemas/schemas'
import { formatCalendarDate } from '@/utils/calendarDate'
import { priorityColor, priorityLabel, statusColor, statusLabel } from '@/utils/taskDisplay'
import { isTaskOverdue } from '@/utils/taskDue'

interface DashboardStat {
	label: string
	value: number
	icon: LucideIcon
	status?: TaskStatus
	due?: 'overdue'
	filterLabel: string
}

export interface DashboardPageProps {
	tasks: Task[]
	appName: string
	appVersion: string
	env?: string
	today: string
}

function statusCount(tasks: Task[], status: TaskStatus) {
	return tasks.filter((t) => t.status === status).length
}

function priorityCount(tasks: Task[], priority: TaskPriority) {
	return tasks.filter((t) => t.priority === priority).length
}

function assigneeRows(tasks: Task[]): Array<{ name: string; value: number; color: string }> {
	const counts = new Map<string, number>()
	for (const task of tasks) {
		const name = task.assignee?.trim() || 'Unassigned'
		counts.set(name, (counts.get(name) ?? 0) + 1)
	}
	return [...counts.entries()]
		.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
		.slice(0, 6)
		.map(([name, value], index) => ({
			name,
			value,
			color: ['teal', 'blue', 'violet', 'cyan', 'orange', 'grape'][index] ?? 'gray',
		}))
}

export function DashboardPage({ tasks, appName, appVersion, env, today }: DashboardPageProps) {
	const done = statusCount(tasks, 'done')
	const completion = tasks.length === 0 ? 0 : Math.round((done / tasks.length) * 100)
	const statusSlices = TASK_STATUSES.flatMap((status) => {
		const value = statusCount(tasks, status)
		if (value === 0) return []
		return [{ name: statusLabel(status), value, color: statusColor(status) }]
	})
	const priorityBars = TASK_PRIORITIES.map((priority) => ({
		priority: priorityLabel(priority),
		count: priorityCount(tasks, priority),
	}))
	const workload = assigneeRows(tasks)
	const stats: DashboardStat[] = [
		{
			label: 'Total',
			value: tasks.length,
			icon: ListTodo,
			filterLabel: 'View all tasks',
		},
		{
			label: statusLabel('pending'),
			value: statusCount(tasks, 'pending'),
			icon: Circle,
			status: 'pending',
			filterLabel: 'Filter tasks by pending status',
		},
		{
			label: statusLabel('in-progress'),
			value: statusCount(tasks, 'in-progress'),
			icon: Clock,
			status: 'in-progress',
			filterLabel: 'Filter tasks by in progress status',
		},
		{
			label: statusLabel('done'),
			value: statusCount(tasks, 'done'),
			icon: CheckCircle,
			status: 'done',
			filterLabel: 'Filter tasks by done status',
		},
		{
			label: 'Overdue',
			value: tasks.filter((task) => isTaskOverdue(task, today)).length,
			icon: Clock,
			due: 'overdue',
			filterLabel: 'Filter tasks that are overdue',
		},
	]

	return (
		<Container size="lg" py={{ base: 'xs', sm: 'md' }} px={0}>
			<Stack gap="xl">
				<div>
					<Title order={2}>Dashboard</Title>
					<Group gap="xs" mt={4} wrap="wrap">
						<Text c="dimmed">Overview of your task management workspace.</Text>
						<Text size="sm" c="dimmed">
							{appName} v{appVersion}
						</Text>
						{env ? (
							<Badge size="sm" variant="light" color="gray">
								{env}
							</Badge>
						) : null}
					</Group>
				</div>

				<SimpleGrid cols={{ base: 1, xs: 2, sm: 3, lg: 5 }}>
					{stats.map((stat) => (
						<Link
							key={stat.label}
							to="/tasks"
							search={stat.due ? { due: stat.due, asOf: today } : stat.status ? { status: stat.status } : {}}
							aria-label={stat.filterLabel}
							style={{ textDecoration: 'none', color: 'inherit' }}
						>
							<Card withBorder padding="lg" className={styles.statCard}>
								<Group justify="space-between" align="flex-start">
									<div>
										<Text size="xs" c="dimmed" tt="uppercase" fw={700}>
											{stat.label}
										</Text>
										<Title order={2} mt={4}>
											{stat.value}
										</Title>
									</div>
									<ThemeIcon
										variant="light"
										color={stat.due ? 'red' : stat.status ? statusColor(stat.status) : 'blue'}
										size="lg"
										radius="md"
									>
										<stat.icon size={20} />
									</ThemeIcon>
								</Group>
							</Card>
						</Link>
					))}
				</SimpleGrid>

				{tasks.length > 0 ? (
					<section aria-label="Task analytics">
						<Title order={3} mb="md">
							Analytics
						</Title>
						<SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
							<Card withBorder padding="lg" radius="md" className={styles.chartCard}>
								<Stack gap="md">
									<div>
										<Title order={4}>Status & Completion</Title>
										<Text size="sm" c="dimmed">
											{completion}% complete · {done} of {tasks.length} done
										</Text>
									</div>
									{statusSlices.length > 0 ? (
										<DonutChart
											data={statusSlices}
											chartLabel={String(tasks.length)}
											withLegend
											withTooltip
											size={160}
											thickness={22}
										/>
									) : null}
									<Progress.Root size="lg" radius="xl">
										{statusSlices.map((slice) => (
											<Progress.Section
												key={slice.name}
												value={(slice.value / tasks.length) * 100}
												color={slice.color}
											/>
										))}
									</Progress.Root>
									<Group gap="xs">
										{statusSlices.map((slice) => (
											<Badge key={slice.name} variant="light" color={slice.color} tt="none">
												{slice.name} {slice.value}
											</Badge>
										))}
									</Group>
								</Stack>
							</Card>

							<Card withBorder padding="lg" radius="md" className={styles.chartCard}>
								<Stack gap="md">
									<div>
										<Title order={4}>Priority & Workload</Title>
										<Text size="sm" c="dimmed">
											Priority mix and top assignees
										</Text>
									</div>
									<BarChart
										h={180}
										data={priorityBars}
										dataKey="priority"
										series={[{ name: 'count', color: 'teal', label: 'Tasks' }]}
										withLegend
										withTooltip
									/>
									{workload.length > 0 ? (
										<BarsList data={workload} barsLabel="Assignee" valueLabel="Tasks" barColor="blue" barHeight={28} />
									) : null}
								</Stack>
							</Card>
						</SimpleGrid>
					</section>
				) : null}

				<div>
					<Group justify="space-between" mb="md">
						<Title order={3}>Recent Tasks</Title>
						<Link to="/tasks" style={{ textDecoration: 'none' }}>
							<Text size="sm" c="teal">
								View all →
							</Text>
						</Link>
					</Group>
					<Stack gap="xs">
						{tasks.slice(0, 5).map((task) => (
							<Link
								key={task.id}
								to="/tasks/$taskId"
								params={{ taskId: task.id }}
								style={{ textDecoration: 'none', color: 'inherit' }}
							>
								<Card withBorder padding="sm">
									<Group justify="space-between" wrap="wrap" gap="xs">
										<Group gap="sm" wrap="wrap" miw={0} flex={1}>
											<Text fw={500} lineClamp={2}>
												{task.title}
											</Text>
											<Badge size="sm" variant="light" color={priorityColor(task.priority)}>
												{priorityLabel(task.priority)}
											</Badge>
											{task.dueDate ? (
												<Text size="xs" c={isTaskOverdue(task, today) ? 'red' : 'dimmed'}>
													{isTaskOverdue(task, today) ? 'Overdue' : 'Due'} {formatCalendarDate(task.dueDate)}
												</Text>
											) : null}
										</Group>
										<Badge variant="dot" color={statusColor(task.status)}>
											{statusLabel(task.status)}
										</Badge>
									</Group>
								</Card>
							</Link>
						))}
					</Stack>
				</div>
			</Stack>
		</Container>
	)
}
