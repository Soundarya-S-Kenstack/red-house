# Website Updates & Feature Requirements

## 1. Post Property – Banner
- Reduce the height of the banner displayed in the **Post Property** page.

## 2. Super Admin – New Advertisement
- In **Super Admin → New Advertisement**, the input fields are currently not accepting text.
- Fix the input fields so the admin can enter content normally.
- Replace the **Image URL** field with an **Upload File** option for advertisement images.

## 3. Super Admin – Master Page
- The `/admin/master` page is not loading.
- Error:
  `Cannot convert object to primitive value`
- Fix the error and ensure the page loads correctly.

## 4. Automatic Listing Approval
- When a new **Property, Project, Product, or Service** is posted:
  - Admin approval should **not** be required.
  - The listing should automatically become visible in the user-facing website.

---

# Project Page Enhancements

## 5. Interactive Plot Map
Add an **Interactive Plot Map** to every project page.

### Plot Status Colors
- 🟢 **Green** – Available / Not Sold
- 🔴 **Red** – Sold

### Plot Details

Each plot must contain the following:

#### 1. Site Number
- Unique plot/site number.

#### 2. Property Type
Options:
- Land
- House

### If Property Type = Land
Include:
- Area (in Cents)
- Facing
- Rate
- Total Price
- Negotiable (Checkbox)

### If Property Type = House
Include:
- Land Area (in Cents)
- Built-up Area (in Sq. Ft.)
- Dimensions:
  - Height – Input 1
  - Height – Input 2
  - Width – Input 1
  - Width – Input 2
- Number of Bedrooms
- Facing
- Rate
- Negotiable (Checkbox)

### Plot Status
- **Available:** Green
- **Sold:** Red

### Plot Information Popup
- Clicking on a plot in the interactive map should open a detailed popup.
- The popup must display all corresponding property information for that plot.

---

# Website Updates

## 6. Hero Advertisement Popup
- Add a **dismissible advertisement popup** in the Hero section.
- Include an **X / Close** button.
- The advertisement should be managed through the Admin Panel.

## 7. Search Bar Advertisement
- Add a **static dismissible advertisement** below the search bar.
- Include an **X / Close** button.
- The advertisement should be managed through the Admin Panel.

## 8. Locality Search Leads
When a user searches for a locality, for example:
- Kajamalai, Trichy

The system should:
1. Capture the user's phone number.
2. Identify the relevant locality.
3. Find all **Channel Partners** associated with that locality.
4. Send the lead to all relevant Channel Partners.

## 9. Rename Agent to Channel Partner
- Rename **Agent** to **Channel Partner** throughout the entire website.
- Update labels, menus, forms, dashboards, messages, notifications, and related UI text.

## 10. Remove Pincode
- Remove the **Pincode** field from all forms throughout the website.

---

# Property Posting

## 11. Photo Upload
- Allow users to upload **0–5 images** for a property listing.

## 12. Additional Property Fields
Add:
- Description
- Nearby Areas
- Map Pin Location
- Facing

### Facing Options
Provide 8 directions:
- North
- South
- East
- West
- North-East
- North-West
- South-East
- South-West

## 13. Channel Partner Details
- Move the pre-filled Channel Partner details to the **bottom of the form**.
- Add clearer explanatory text so users understand why the Channel Partner details are displayed.

---

# Project Posting

## 14. Project Form Changes

### Remove
- Builder field
- Price field
- Units field
- BHK field
- Latitude field
- Longitude field

### Project Type
Change the Project Type options to:
- Apartment
- Layout

### Replace Location Fields
- Remove separate Latitude and Longitude inputs.
- Add **Map Pin Location** instead.

### Add
- Loan Available (Checkbox)
- Up to 10 photo uploads
- YouTube Video Link
- Nearby Areas

### Amenities
Only allow:
- Society
- Furniture

### Description
- Move the **Description** field to the **end of the project posting form**.

---

# General Changes

## 15. Remove Plots/Land from Project Module
- Remove **Plots/Land** wherever it appears within the Project module.
- Ensure the Project module uses the updated project types and plot-map functionality described above.

## 16. Search Categories
Update the search categories to:

- Buy
- Rent
- Wanted
- Projects
- Products
- Services

### Remove
- PG category entirely.

---

# Channel Partner Notifications

## 17. WhatsApp Sharing
- When a new property is posted, automatically share the property details with the **relevant Channel Partners via WhatsApp**.
- Only Channel Partners relevant to the property's locality/area should receive the notification.

---

# Listing Expiry

## 18. Property Listings
- Property listings should automatically expire after **60 days**.
- Expired property listings should no longer be shown as active listings to users.

## 19. Projects, Products, and Services
- **Projects** should remain active for **6 months**.
- **Products** should remain active for **6 months**.
- **Services** should remain active for **6 months**.
- After 6 months, these listings should be automatically removed/deactivated from the user-facing website.

---

# Summary of Listing Duration

| Listing Type | Active Duration |
|---|---:|
| Property | 60 Days |
| Project | 6 Months |
| Product | 6 Months |
| Service | 6 Months |

# Important Implementation Notes

- All newly posted listings should be automatically published without admin approval.
- All advertisement content should be manageable from the Super Admin Panel.
- The **Agent** terminology should be completely replaced with **Channel Partner**.
- Pincode should be removed from all forms.
- Locality-based lead distribution should be restricted to relevant Channel Partners.
- Interactive project plots must clearly indicate availability using **Green (Available)** and **Red (Sold)**.


In New Property posting modal in super admin page first ask three options like 1.Buy, 2.Rent/Lease , 3.Wanted and then open the modal according to it.