import { demoId } from './demo-config.mjs';

const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', dateStyle: 'short' });
const dayMs = 86_400_000;

export async function seedDepartmentSamples(prisma, now) {
  await prisma.$transaction(async tx => {
    // A unique specimen is the marker for this complete, atomic set of fixtures.
    if (await tx.labSpecimen.findUnique({ where: { identifier: 'DEMO-SPEC-001' } })) return;
    const date = offset => day.format(new Date(now.getTime() + offset * dayMs));
    const admin = demoId('admin');
    const clinician = demoId('doctor');
    const nurse = demoId('nurse');
    const lab = demoId('lab');
    const reception = demoId('reception');
    const doctor = await tx.doctor.findUniqueOrThrow({ where: { userId: clinician } });
    const portalPatient = (await tx.patientPortalLink.findUniqueOrThrow({
      where: { userId: demoId('patient') }, include: { patient: true },
    })).patient;
    const [medicine, template, partner, payer] = await Promise.all([
      tx.medicineBatch.findFirstOrThrow({ where: { lot: 'DEMO-LOT' }, include: { medicine: true } }).then(row => row.medicine),
      tx.laboratoryTest.findUniqueOrThrow({ where: { id: 'hms-demo-template' } }),
      tx.externalLabPartner.findUniqueOrThrow({ where: { name: 'Demo Reference Laboratory' } }),
      tx.payer.findUniqueOrThrow({ where: { name: 'Demo Health Plan' } }),
    ]);
    const sample = 'Fictional record for HMS demonstration.';
    async function patient(firstName, lastName, phone, gender = 'OTHER') {
      return tx.patient.create({ data: { firstName, lastName, phone, gender, dateOfBirth: new Date('1995-06-12') } });
    }
    const antenatal = await patient('Demo Amina', 'Reed', '00000000011', 'FEMALE');
    const criticalCare = await patient('Demo David', 'Shah', '00000000012');
    const emergency = await patient('Demo Zara', 'Malik', '00000000013');
    await patient('Demo Zara', 'Malik', '00000000013');
    async function appointment(person, offset, time, status) {
      return tx.appointment.create({ data: {
        patientId: person.id, doctorId: doctor.id, firstName: person.firstName || 'Demo', lastName: person.lastName || 'Patient',
        phone: person.phone || '00000000000', gender: person.gender || 'OTHER', age: 30, appointmentType: 'CHECKUP',
        appointmentDate: new Date(date(offset)), appointmentTime: time, paymentMethod: 'CASH',
        fee: 500, status, reason: sample, createdByUserId: reception,
      } });
    }
    const completed = await appointment(portalPatient, 0, '08:30', 'COMPLETED');
    const checkedIn = await appointment(antenatal, 0, '13:30', 'CHECKED_IN');
    const upcoming = await appointment(emergency, 1, '11:30', 'SCHEDULED');
    await tx.appointmentSmsPreference.create({ data: { appointmentId: upcoming.id, phone: '+12025550117', enabledBy: reception } });
    await tx.appointmentSms.create({ data: { appointmentId: upcoming.id, revision: 1, kind: 'REMINDER',
      phone: '+12025550117', visitDate: date(1), visitTime: '11:30', availableAt: now,
      expiresAt: new Date(now.getTime() + dayMs), status: 'SUPERSEDED', events: { create: { status: 'SUPERSEDED' } } } });
    await tx.outpatientVital.create({ data: { appointmentId: completed.id, actorId: nurse, actorName: 'Demo nurse',
      actorRole: 'NURSE', pulse: 72, temperature: 36.8, requestKey: 'demo-vitals-001' } });
    await tx.patientAllergy.create({ data: { appointmentId: completed.id, patientId: portalPatient.id,
      substance: 'Demo adhesive', substanceKey: 'demo adhesive', category: 'OTHER', severity: 'MILD',
      reaction: 'Synthetic example', actorId: clinician, actorName: doctor.name || 'Demo doctor' } });
    await tx.outpatientNote.create({ data: { appointmentId: completed.id, subjective: sample, objective: sample,
      assessment: 'Demo follow-up', plan: 'Example only', authorId: clinician,
      authorName: 'Demo doctor', signedAt: now, signedById: clinician, signedByName: 'Demo doctor' } });
    const prescription = await tx.prescription.create({ data: { appointmentId: completed.id, doctorId: doctor.id,
      patientId: portalPatient.id, diagnosis: 'Synthetic follow-up', advice: sample,
      medicines: { create: { medicineId: medicine.id, dosage: 'Demo dose', frequency: 'Demo schedule',
        duration: 'Demo duration', quantity: 1, instructions: sample } } } });
    const labOrder = { prescriptionId: prescription.id, patientId: portalPatient.id, doctorId: doctor.id,
      laboratoryTestId: template.id, priority: 'ROUTINE' };
    const report = JSON.stringify({ name: 'Demo Lab Panel', rows: [], textResult: 'Demo laboratory report', notes: sample });
    await tx.labTestRequest.create({ data: { ...labOrder, testName: 'Demo Lab Panel', status: 'COMPLETED',
      basePriceAtRequest: 350, finalPrice: 350, sampleCollectedAt: now, completedAt: now, releasedById: lab,
      releasedReport: report, specimen: { create: { identifier: 'DEMO-SPEC-001', actorId: lab } },
      reportRevisions: { create: { version: 2, snapshot: report, reason: sample, authorId: lab,
        authorName: 'Demo lab', requestKey: 'demo-lab-revision-001' } },
      criticalAlerts: { create: { version: 2, message: 'Simulated critical alert for acknowledgement practice.',
        authorId: lab, authorName: 'Demo lab' } } } });
    await tx.labTestRequest.create({ data: { ...labOrder, testName: 'Demo External Panel', status: 'IN_PROGRESS',
      referral: { create: { partnerId: partner.id, partnerName: partner.name, reference: 'DEMO-EXT-001',
        status: 'SENT', sentAt: now, note: sample } } } });
    await tx.labTestRequest.create({ data: { ...labOrder, testName: 'Demo Pending Panel', status: 'PENDING' } });
    await tx.testRequest.create({ data: { testName: 'Demo special panel', patientId: antenatal.id, doctorId: doctor.id, appointmentId: checkedIn.id } });
    await tx.medicineRequest.create({ data: { medicineName: 'Demo requested supply', patientId: antenatal.id,
      requestedByDoctor: doctor.id, appointmentId: checkedIn.id } });
    await tx.imagingOrder.createMany({ data: [
      { appointmentId: completed.id, doctorId: doctor.id, modality: 'XRAY', study: 'Demo X-ray', indication: sample, priority: 'ROUTINE',
        status: 'RELEASED', accession: 'DEMO-IMG-001', performedAt: now, releasedAt: now, releasedByName: 'Demo imaging',
        findings: sample, impression: 'Synthetic imaging result' },
      { appointmentId: checkedIn.id, doctorId: doctor.id, modality: 'ULTRASOUND', study: 'Demo ultrasound', indication: sample, priority: 'ROUTINE' },
    ] });

    const ward = await tx.careWard.create({ data: { name: 'Demo Intensive Care', kind: 'ICU',
      beds: { create: [{ label: 'ICU-1' }, { label: 'ICU-2' }] } }, include: { beds: true } });
    await tx.careWard.create({ data: { name: 'Demo Emergency', kind: 'EMERGENCY', beds: { create: [{ label: 'ED-1' }, { label: 'ED-2' }] } } });
    await tx.careStay.create({ data: { patientId: emergency.id, doctorId: doctor.id,
      source: 'EMERGENCY', status: 'TRIAGED', arrivalReason: sample,
      events: { create: { kind: 'TRIAGE', actorId: nurse, actorName: 'Demo nurse', note: sample, data: JSON.stringify({ priority: 3 }) } } } });
    const icu = await tx.careStay.create({ data: { patientId: criticalCare.id, doctorId: doctor.id,
      source: 'DIRECT', status: 'ADMITTED', admittedAt: now, arrivalReason: sample,
      occupancy: { create: { bedId: ward.beds[0].id } },
      icuEpisodes: { create: { observations: { create: { actorId: nurse, actorName: 'Demo nurse',
        observedAt: now, measurements: JSON.stringify({ pulse: 74, spo2: 98 }), notes: sample, requestKey: 'demo-icu-001' } } } },
      doses: { create: { medicineId: medicine.id, medicineName: medicine.medicineName, dose: 'Demo dose',
        route: 'ORAL', stockUnits: 1, dueAt: now, orderedById: clinician, orderedByName: 'Demo doctor' } },
      charges: { create: { description: 'Demo inpatient charge', amountMinor: 25000, actorId: admin, requestKey: 'demo-inpatient-charge-001' } } } });
    const discharge = await tx.careStay.create({ data: { patientId: portalPatient.id, doctorId: doctor.id, source: 'DIRECT',
      status: 'DISCHARGED', arrivedAt: new Date(now.getTime() - dayMs), admittedAt: new Date(now.getTime() - dayMs), endedAt: now,
      arrivalReason: sample, events: { create: { kind: 'DISCHARGE', actorId: clinician, actorName: 'Demo doctor',
        note: 'Sample discharge summary', data: JSON.stringify({ instructions: sample, disposition: 'DISCHARGED' }) } } } });
    const transferral = await tx.careStay.create({ data: { patientId: emergency.id, doctorId: doctor.id, source: 'DIRECT',
      status: 'REFERRED', arrivedAt: new Date(now.getTime() - dayMs), endedAt: now, arrivalReason: sample } });
    await tx.facilityOutbound.create({ data: { id: 'demo-transfer-001', stayId: transferral.id, target: 'DEMO-PARTNER',
      packet: '', offeredById: clinician, offeredByName: 'Demo doctor', completedAt: now, destinationStay: 101, completedById: clinician } });
    await tx.maternityCase.create({ data: { patientId: antenatal.id, doctorId: doctor.id, nurseId: nurse,
      appointmentId: checkedIn.id, dueOn: date(45), entries: { create: { kind: 'ANTENATAL', actorId: clinician,
        actorName: 'Demo doctor', details: JSON.stringify({ notes: sample }), requestKey: 'demo-maternity-001' } } } });
    await tx.operatingTheatre.create({ data: { name: 'Demo Theatre One', cases: { create: {
      patientId: criticalCare.id, careStayId: icu.id, surgeonId: doctor.id, nurseId: nurse, procedure: 'Demo procedure',
      priority: 'ELECTIVE', startsAt: new Date(date(1) + 'T09:00:00+05:00'), endsAt: new Date(date(1) + 'T10:00:00+05:00'),
    } } } });
    await tx.bloodDonor.create({ data: { reference: 'DEMO-DONOR-001', firstName: 'Demo', lastName: 'Donor',
      units: { create: { identifier: 'DEMO-UNIT-001', donationRef: 'DEMO-DONATION-001', component: 'RED_CELLS',
        group: 'O+', storage: 'Demo refrigerator', collectedAt: now, expiresAt: new Date(now.getTime() + 30 * dayMs) } } } });
    await tx.bloodRequest.create({ data: { patientId: criticalCare.id, doctorId: doctor.id, nurseId: nurse,
      careStayId: icu.id, component: 'RED_CELLS', indication: sample } });

    const openReceptionShift = await tx.cashierShift.findFirst({ where: { actorId: reception, closedAt: null } });
    const cashier = openReceptionShift ? 'hms-demo-cashier-history' : reception;
    const shift = await tx.cashierShift.create({ data: { actorId: cashier, cashierName: 'Demo cashier', businessDate: date(0),
      openedAt: new Date(now.getTime() - 3600000), openingCashMinor: 10000n, openKey: 'demo-shift-open-001' } });
    await tx.cashierShiftTotal.createMany({ data: [
      { shiftId: shift.id, method: 'CASH', paidMinor: 50000n, refundedMinor: 5000n, paymentCount: 1, refundCount: 1, observedMinor: 55000n },
      ...['CARD', 'TRANSFER'].map(method => ({ shiftId: shift.id, method, paidMinor: 0n, refundedMinor: 0n,
        paymentCount: 0, refundCount: 0, observedMinor: 0n })),
    ] });
    await tx.invoice.create({ data: { appointmentId: completed.id, patientName: 'Demo Patient', actorId: admin, totalMinor: 50000,
      lines: { create: { sourceKey: `appointment:${completed.id}`, description: 'Demo consultation', amountMinor: 50000 } },
      payments: { create: { amountMinor: 50000, method: 'CASH', actorId: cashier, requestKey: 'demo-payment-001',
        cashierShiftId: shift.id, refunds: { create: { amountMinor: 5000, kind: 'CORRECTION', reason: sample,
          actorId: cashier, requestKey: 'demo-refund-001', cashierShiftId: shift.id } } } } } });
    await tx.cashierShift.update({ where: { id: shift.id }, data: { closedAt: new Date(), closeKey: 'demo-shift-close-001' } });
    const coverage = await tx.payerCoverage.create({ data: { patientId: portalPatient.id, payerId: payer.id, memberRef: 'DEMO-MEMBER-001', validFrom: date(-30) } });
    const inpatientInvoice = await tx.invoice.create({ data: { careStayId: discharge.id, patientName: 'Demo Patient',
      actorId: admin, totalMinor: 25000, lines: { create: { sourceKey: 'demo-inpatient-001', description: 'Demo ward charge', amountMinor: 25000 } } } });
    await tx.payerClaim.create({ data: { invoiceId: inpatientInvoice.id, coverageId: coverage.id,
      payerName: payer.name, payerKind: payer.kind, memberRef: coverage.memberRef, requestedMinor: 25000, status: 'SUBMITTED' } });
    await tx.supplier.create({ data: { name: 'Demo Medical Supplies', contactName: 'Demo supplier', email: 'supplier@hms.example.test',
      orders: { create: { actorId: admin, lines: { create: { medicineId: medicine.id, quantity: 20, unitCostMinor: 8000 } } } } } });
    await tx.rosterShift.createMany({ data: [
      [nurse, 'Inpatient care'], [clinician, 'Outpatient clinic'], [reception, 'Reception'], [lab, 'Laboratory'], [demoId('pharmacy'), 'Pharmacy'],
    ].map(([userId, department]) => ({ userId, department, actorId: admin,
      startsAt: new Date(date(0) + 'T08:00:00+05:00'), endsAt: new Date(date(0) + 'T16:00:00+05:00') })) });
    await tx.incident.create({ data: { title: 'Demo equipment inspection', category: 'EQUIPMENT', severity: 'LOW',
      location: 'Demo Intensive Care', details: sample, reporterId: nurse, reporterName: 'Demo nurse' } });
  }, { timeout: 20000 });
}
