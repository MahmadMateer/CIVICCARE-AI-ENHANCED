import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function main() {
  console.log('[Seed] Starting idempotent CIVICCARE database seed...')

  const departments = [
    {
      name: 'Road Maintenance Department',
      description: 'Road repair, potholes, footpaths, and surface maintenance.',
      head: 'Chief Engineer S. Rao',
      contactEmail: 'road@civiccare.in',
      contactPhone: '0824-2220101',
      address: 'Municipal Civil Wing, Lalbagh, Mangaluru',
      isActive: true,
    },
    {
      name: 'Sanitation Department',
      description: 'Garbage collection, solid waste management, and public cleanliness.',
      head: 'Dr. Kavya Nair',
      contactEmail: 'sanitation@civiccare.in',
      contactPhone: '0824-2220102',
      address: 'Solid Waste Management Office, Hampankatta, Mangaluru',
      isActive: true,
    },
    {
      name: 'Water Supply Department',
      description: 'Water leakage, pipeline bursts, and municipal water supply issues.',
      head: 'Harish Pai',
      contactEmail: 'water@civiccare.in',
      contactPhone: '0824-2220103',
      address: 'Water Works Complex, Bendoorwell, Mangaluru',
      isActive: true,
    },
    {
      name: 'Electrical Department',
      description: 'Streetlights, traffic poles, and municipal electrical infrastructure.',
      head: 'Meera Kulkarni',
      contactEmail: 'electrical@civiccare.in',
      contactPhone: '0824-2220104',
      address: 'Municipal Electrical Division, Bejai, Mangaluru',
      isActive: true,
    },
    {
      name: 'Drainage Department',
      description: 'Stormwater drains, clogged culverts, and urban flood prevention.',
      head: 'Vishal Rao',
      contactEmail: 'drainage@civiccare.in',
      contactPhone: '0824-2220105',
      address: 'Stormwater & Drainage Cell, Kadri, Mangaluru',
      isActive: true,
    },
    {
      name: 'Public Infrastructure Department',
      description: 'Public parks, bus shelters, community halls, and civic infrastructure.',
      head: 'Anita Dsouza',
      contactEmail: 'infrastructure@civiccare.in',
      contactPhone: '0824-2220106',
      address: 'Urban Infrastructure Wing, Ballalbagh, Mangaluru',
      isActive: true,
    },
    {
      name: 'Traffic and Road Safety Department',
      description: 'Signage, zebra crossings, speed breakers, and traffic safety.',
      head: 'Rohan Shetty',
      contactEmail: 'traffic@civiccare.in',
      contactPhone: '0824-2220107',
      address: 'Traffic Engineering Cell, Jyothi Circle, Mangaluru',
      isActive: true,
    },
    {
      name: 'Public Health Department',
      description: 'Mosquito control, sanitation hazards, and public health inspections.',
      head: 'Dr. Leela Kumar',
      contactEmail: 'health@civiccare.in',
      contactPhone: '0824-2220108',
      address: 'Municipal Health Centre, Attavar, Mangaluru',
      isActive: true,
    },
  ]

  const deptMap = {}
  for (const dept of departments) {
    const record = await prisma.department.upsert({
      where: { name: dept.name },
      update: {},
      create: dept,
    })
    deptMap[dept.name] = record
  }

  const adminPass = await bcrypt.hash(process.env.SEED_ADMIN_PASSWORD || 'Admin@123', 10)
  const officerPass = await bcrypt.hash(process.env.SEED_OFFICER_PASSWORD || 'Officer@123', 10)
  const citizenPass = await bcrypt.hash(process.env.SEED_CITIZEN_PASSWORD || 'Citizen@123', 10)

  const admin = await prisma.user.upsert({
    where: { email: 'admin@civiccare.in' },
    update: {},
    create: {
      email: 'admin@civiccare.in',
      passwordHash: adminPass,
      name: 'Municipal Admin',
      phone: '1800 202 2026',
      role: 'ADMIN',
      emailVerified: true,
      adminProfile: {
        create: {
          employeeId: 'ADM-0001',
          designation: 'Municipal Commissioner',
          city: 'Mangaluru',
        },
      },
      settings: { create: {} },
    },
  })

  const officers = [
    {
      email: 'arjun.naik@civiccare.in',
      name: 'Arjun Naik',
      phone: '+91 98450 11001',
      employeeId: 'EMP-4101',
      departmentName: 'Road Maintenance Department',
      designation: 'Field Officer',
      area: 'Hampankatta',
    },
    {
      email: 'meera.kulkarni@civiccare.in',
      name: 'Meera Kulkarni',
      phone: '+91 98450 11002',
      employeeId: 'EMP-4202',
      departmentName: 'Electrical Department',
      designation: 'Senior Officer',
      area: 'Indiranagar',
    },
    {
      email: 'vishal.rao@civiccare.in',
      name: 'Vishal Rao',
      phone: '+91 98450 11003',
      employeeId: 'EMP-4303',
      departmentName: 'Drainage Department',
      designation: 'Field Officer',
      area: 'Udupi',
    },
  ]

  const officerMap = {}
  for (const off of officers) {
    const user = await prisma.user.upsert({
      where: { email: off.email },
      update: {},
      create: {
        email: off.email,
        passwordHash: officerPass,
        name: off.name,
        phone: off.phone,
        role: 'OFFICER',
        emailVerified: true,
        officerProfile: {
          create: {
            employeeId: off.employeeId,
            departmentId: deptMap[off.departmentName].id,
            designation: off.designation,
            area: off.area,
            permissions: {
              canAccept: true,
              canInspect: true,
              canResolve: true,
              canReassign: false,
            },
          },
        },
        settings: { create: {} },
      },
    })
    officerMap[off.email] = user
  }

  const citizen = await prisma.user.upsert({
    where: { email: 'ananya@civiccare.in' },
    update: {},
    create: {
      email: 'ananya@civiccare.in',
      passwordHash: citizenPass,
      name: 'Ananya Rao',
      phone: '+91 98765 43210',
      role: 'CITIZEN',
      emailVerified: true,
      citizenProfile: {
        create: {
          city: 'Mangaluru',
          state: 'Karnataka',
          pincode: '575001',
        },
      },
      settings: { create: {} },
    },
  })

  const sampleComplaints = [
    {
      complaintNumber: 'CC-2026-1048',
      citizenId: citizen.id,
      departmentId: deptMap['Road Maintenance Department'].id,
      assignedOfficerId: officerMap['arjun.naik@civiccare.in'].id,
      title: 'Large pothole near Hampankatta junction',
      category: 'Road Maintenance',
      description: 'Deep pothole near bus stop causing slow traffic and two-wheeler skids.',
      address: 'Hampankatta, Mangaluru',
      lat: 12.8704,
      lng: 74.8429,
      accuracy: 12,
      locationMethod: 'GPS',
      status: 'IN_PROGRESS',
      priority: 'HIGH',
      remarks: 'Inspection completed. Repair crew scheduled.',
      officerRemarks: 'Site inspected; cold-mix patching scheduled.',
      acceptedAt: new Date(Date.now() - 2 * 86400000),
      startedAt: new Date(Date.now() - 86400000),
    },
    {
      complaintNumber: 'CC-2026-1042',
      citizenId: citizen.id,
      departmentId: deptMap['Sanitation Department'].id,
      title: 'Garbage pile beside public market',
      category: 'Sanitation',
      description: 'Uncollected waste accumulating near market entrance for two days.',
      address: 'Devaraja Market, Mysuru',
      lat: 12.3051,
      lng: 76.6551,
      accuracy: 18,
      locationMethod: 'GPS',
      status: 'PENDING',
      priority: 'MEDIUM',
      remarks: 'Complaint received and awaiting initial review.',
    },
    {
      complaintNumber: 'CC-2026-1039',
      citizenId: citizen.id,
      departmentId: deptMap['Electrical Department'].id,
      assignedOfficerId: officerMap['meera.kulkarni@civiccare.in'].id,
      title: 'Streetlight not working for a week',
      category: 'Electrical',
      description: 'Three consecutive LED poles on 100ft road remain dark after sunset.',
      address: 'Indiranagar, Bengaluru',
      lat: 12.9719,
      lng: 77.6412,
      accuracy: 10,
      locationMethod: 'GPS',
      status: 'RESOLVED',
      priority: 'MEDIUM',
      remarks: 'Streetlight fixture replaced and verified at night.',
      resolutionReport: 'Replaced faulty LED driver and tested illumination across 3 poles.',
      resolutionLocationLat: 12.9720,
      resolutionLocationLng: 77.6413,
      resolutionSubmittedAt: new Date(Date.now() - 86400000),
      resolvedAt: new Date(Date.now() - 86400000),
      verifiedAt: new Date(Date.now() - 43200000),
      verifiedBy: admin.id,
    },
  ]

  for (const item of sampleComplaints) {
    const existing = await prisma.complaint.findUnique({
      where: { complaintNumber: item.complaintNumber },
    })
    if (!existing) {
      const created = await prisma.complaint.create({ data: item })
      await prisma.complaintStatusHistory.create({
        data: {
          complaintId: created.id,
          status: created.status,
          changedBy: citizen.id,
          remarks: created.remarks,
        },
      })
      if (created.assignedOfficerId) {
        await prisma.complaintAssignment.create({
          data: {
            complaintId: created.id,
            officerId: created.assignedOfficerId,
            assignedBy: admin.id,
            acceptedAt: created.acceptedAt,
            notes: created.remarks,
          },
        })
      }
    }
  }

  const defaultSettings = [
    { key: 'platform_name', value: 'CIVICCARE', isSecret: false, description: 'Platform display name' },
    { key: 'contact_email', value: 'support@civiccare.in', isSecret: false, description: 'Official support email' },
    { key: 'contact_phone', value: '1800 202 2026', isSecret: false, description: 'Helpline phone number' },
    { key: 'platform_address', value: 'Municipal Corporation, Smart City', isSecret: false, description: 'Headquarters address' },
    { key: 'default_city', value: 'Mangaluru', isSecret: false, description: 'Default operating city' },
    { key: 'timezone', value: 'Asia/Kolkata', isSecret: false, description: 'Platform timezone' },
    { key: 'date_format', value: 'DD/MM/YYYY', isSecret: false, description: 'Date display format' },
    { key: 'ai_enabled', value: 'true', isSecret: false, description: 'Enable CIVICCARE Assistant chatbot' },
    { key: 'ai_provider', value: 'demo', isSecret: false, description: 'AI provider (demo or openai)' },
    { key: 'ai_model', value: 'civiccare-assistant-v1', isSecret: false, description: 'AI model identifier' },
    { key: 'ai_max_tokens', value: '500', isSecret: false, description: 'Maximum AI response tokens' },
    { key: 'ai_rate_limit', value: '30', isSecret: false, description: 'AI requests per minute per user' },
    { key: 'session_timeout_ms', value: '86400000', isSecret: false, description: 'Session timeout in milliseconds' },
    { key: 'max_login_attempts', value: '5', isSecret: false, description: 'Max failed login attempts before lockout' },
    { key: 'lockout_duration_ms', value: '900000', isSecret: false, description: 'Account lockout duration in milliseconds' },
    { key: 'password_min_length', value: '8', isSecret: false, description: 'Minimum password length policy' },
    { key: 'email_notifications_enabled', value: 'true', isSecret: false, description: 'Global email notifications toggle' },
    { key: 'sms_notifications_enabled', value: 'false', isSecret: false, description: 'Global SMS notifications toggle' },
  ]

  for (const s of defaultSettings) {
    await prisma.systemSettings.upsert({
      where: { key: s.key },
      update: {},
      create: s,
    })
  }

  console.log('[Seed] Seed complete.')
}

main()
  .catch((err) => {
    console.error('[Seed] Error:', err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
