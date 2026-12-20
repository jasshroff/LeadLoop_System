import * as enquiries from '../services/enquiryService.js';

export function readSettings(req, res) {
  res.json({ data: enquiries.getEnquirySettings(req.user) });
}

export async function updateSettings(req, res) {
  res.json({ data: await enquiries.saveEnquirySettings(req.user, req.validated) });
}

export async function replaceLink(req, res) {
  res.json({ data: await enquiries.replaceEnquiryLink(req.user) });
}

export async function readForm(req, res) {
  const owner = await enquiries.findFormOwner(req.params.slug);
  res.json({ data: { businessName: owner.businessName } });
}

export async function submit(req, res) {
  const { website, ...enquiry } = req.validated;
  const owner = await enquiries.findFormOwner(req.params.slug);
  // People never see the `website` field, so only a bot fills it in. Let it think it worked.
  const lead = website ? null : await enquiries.receiveEnquiry(owner, enquiry);
  // The same answer every time: the form never reveals what the business has on record.
  res.status(201).json({ data: { received: true } });
  if (lead) {
    enquiries
      .thankEnquirer(owner, lead, req.app.locals.googleDeps)
      .catch((err) => console.error('Enquiry thank-you failed', err));
  }
}
