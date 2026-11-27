export function updateProfileFromForm(form: HTMLFormElement): void {
  const data = new FormData(form);
  const name = String(data.get('name') ?? '');
  const email = String(data.get('email') ?? '');
  const nameLabel = document.getElementById('profile-name');
  const emailLabel = document.getElementById('profile-email');

  if (nameLabel) nameLabel.textContent = name;
  if (emailLabel) emailLabel.textContent = email;
}
